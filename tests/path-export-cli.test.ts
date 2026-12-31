import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configFile } from '../src/core/paths'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(repo, 'src', 'cli', 'index.ts')
const demoTemplate = path.join(repo, 'templates', 'demo')

function premisa(args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', cli, ...args], {
    cwd: repo,
    encoding: 'utf8',
    timeout: 30_000,
  })
}

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'premisa-path-cli-'))
}

function copyDemo(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-path-cli-demo-')), 'project')
  cpSync(demoTemplate, dir, { recursive: true })
  return dir
}

describe('premisa init --destinations with path tools', () => {
  it('accepts grok-build and copilot and leaves them off when omitted', () => {
    const chosen = emptyDir()
    const init = premisa(['init', chosen, '--destinations', 'agents,grok-build,copilot', '--lang', 'en'])
    expect(init.status, init.stdout + init.stderr).toBe(0)
    expect(parse(readFileSync(configFile(chosen), 'utf8')).destinations).toEqual({
      agents: true,
      claude: false,
      'grok-build': true,
      copilot: true,
      speckit: false,
    })

    const omitted = emptyDir()
    expect(premisa(['init', omitted, '--destinations', 'agents', '--lang', 'en']).status).toBe(0)
    expect(parse(readFileSync(configFile(omitted), 'utf8')).destinations).toMatchObject({
      agents: true,
      'grok-build': false,
      copilot: false,
    })
  })
})

describe('premisa export grok-build and copilot', () => {
  it('writes every current file of the destination from the demo', () => {
    const dir = copyDemo()
    const file = configFile(dir)
    const config = parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    const destinations = { ...(config.destinations as Record<string, boolean>), 'grok-build': true, copilot: true }
    writeFileSync(file, stringify({ ...config, destinations }))

    const grok = premisa(['export', 'grok-build', dir])
    expect(grok.status, grok.stdout + grok.stderr).toBe(0)
    expect(existsSync(path.join(dir, '.cursor/rules/premisa-src-tienda.mdc'))).toBe(true)
    expect(existsSync(path.join(dir, '.cursor/rules/premisa-src-devoluciones.mdc'))).toBe(true)
    expect(existsSync(path.join(dir, '.cursor/rules/premisa-src-api.mdc'))).toBe(true)

    const copilot = premisa(['export', 'copilot', dir])
    expect(copilot.status, copilot.stdout + copilot.stderr).toBe(0)
    expect(existsSync(path.join(dir, '.github/instructions/premisa-src-tienda.instructions.md'))).toBe(true)
    expect(existsSync(path.join(dir, '.github/instructions/premisa-src-devoluciones.instructions.md'))).toBe(true)
    expect(existsSync(path.join(dir, '.github/instructions/premisa-src-api.instructions.md'))).toBe(true)
  })
})
