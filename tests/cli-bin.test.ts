import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { request as httpRequest } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = mkdtempSync(path.join(tmpdir(), 'premisa-cli-'))
const distCli = path.join(repo, 'dist', 'cli', 'index.js')
const cli = path.join(outDir, 'cli', 'index.js')

let distMtime: number | null = null

function rawGet(port: number, urlPath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, path: urlPath, method: 'GET' }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    req.on('error', reject)
    req.end()
  })
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        server.close()
        reject(new Error('No port'))
        return
      }
      const { port } = address
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
  })
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      resolve()
    }, 2000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

beforeAll(() => {
  distMtime = existsSync(distCli) ? statSync(distCli).mtimeMs : null
  const tsupPackage = require.resolve('tsup/package.json')
  const tsupBin = (JSON.parse(readFileSync(tsupPackage, 'utf8')) as { bin: { tsup: string } }).bin.tsup
  const tsupCli = path.join(path.dirname(tsupPackage), tsupBin)
  const result = spawnSync(process.execPath, [tsupCli, '--out-dir', outDir], {
    cwd: repo,
    encoding: 'utf8',
    timeout: 120_000,
  })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'tsup failed')
  // The temp build sits outside this repo, so Node needs the package type and its dependencies.
  writeFileSync(path.join(outDir, 'package.json'), '{"type":"module"}\n')
  symlinkSync(path.join(repo, 'node_modules'), path.join(outDir, 'node_modules'), 'dir')
}, 120_000)

afterAll(() => {
  if (distMtime === null) expect(existsSync(distCli)).toBe(false)
  else expect(statSync(distCli).mtimeMs).toBe(distMtime)
})

describe('compiled cli', () => {
  it('prints the version injected from package.json', () => {
    const version = (JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8')) as { version: string }).version
    const result = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(result.stdout.trim()).toBe(version)
    expect(readFileSync(cli, 'utf8').split('\n')[0]).toBe('#!/usr/bin/env node')
  })

  it('runs check on the invalid-when fixture', () => {
    const root = path.join(repo, 'tests', 'fixtures', 'broken', 'invalid-when')
    const result = spawnSync(process.execPath, [cli, 'check', root], { encoding: 'utf8' })
    expect(result.status).toBe(1)
    expect(result.stdout).toContain(`${path.join(root, '.premisa', 'items', 'HR-004.md')}:4: invalid: when: Invalid when`)
  })

  it('serves / from the ui next to the installed file when cwd is elsewhere', async () => {
    expect(cli.startsWith(outDir)).toBe(true)
    expect(outDir.startsWith(tmpdir())).toBe(true)
    const ui = path.join(outDir, 'ui')
    mkdirSync(ui, { recursive: true })
    writeFileSync(path.join(ui, 'index.html'), '<!doctype html>INSTALL_MARKER')
    const project = mkdtempSync(path.join(tmpdir(), 'premisa-proj-'))
    const init = spawnSync(process.execPath, [cli, 'init', project, '--destinations', 'agents'], { encoding: 'utf8' })
    expect(init.status, init.stderr || init.stdout).toBe(0)

    const cwd = mkdtempSync(path.join(tmpdir(), 'premisa-cwd-'))
    writeFileSync(path.join(cwd, 'index.html'), '<!doctype html>CWD_MARKER')
    writeFileSync(path.join(outDir, 'package.json'), '{"secret":"OUTSIDE_UI_FILE"}')
    const port = await freePort()
    const child = spawn(process.execPath, [cli, project, '--no-open'], {
      cwd,
      env: { ...process.env, PREMISA_PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout\n${stdout}\n${stderr}`)), 10_000)
        let settled = false
        const finish = (error?: Error) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          if (error) reject(error)
          else resolve()
        }
        child.stdout?.on('data', (chunk: Buffer) => {
          stdout += chunk.toString()
          if (stdout.includes('Premisa http://')) finish()
        })
        child.stderr?.on('data', (chunk: Buffer) => {
          stderr += chunk.toString()
        })
        child.once('exit', (code) => finish(new Error(`exit ${code}\n${stdout}\n${stderr}`)))
      })
      const page = await fetch(`http://127.0.0.1:${port}/`)
      const html = await page.text()
      expect(page.status).toBe(200)
      expect(html).toContain('INSTALL_MARKER')
      expect(html).not.toContain('CWD_MARKER')

      const escaped = await rawGet(port, '/../package.json')
      const encoded = await rawGet(port, '/%2e%2e/package.json')
      const url = stdout.match(/Premisa (http:\/\/127\.0\.0\.1:\d+\/\?token=([A-Za-z0-9_-]+))/)
      expect(url).not.toBeNull()
      const denied = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`)
      const missing = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`, {
        headers: { 'X-Premisa-Token': url?.[2] ?? '' },
      })
      expect(escaped).not.toContain('OUTSIDE_UI_FILE')
      expect(encoded).not.toContain('OUTSIDE_UI_FILE')
      expect(denied.status).toBe(401)
      expect(await denied.json()).toEqual({ code: 'unauthorized', message: 'Invalid session token' })
      expect(missing.status).toBe(404)
      expect(await missing.json()).toEqual({ code: 'not-found', message: 'Not found' })
    } finally {
      await stop(child)
    }
  }, 30_000)
})
