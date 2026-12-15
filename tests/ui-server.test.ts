import type { AddressInfo } from 'node:net'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/server/app'

const marker = '<!doctype html>UI_MARKER'
const outside = '{"secret":"OUTSIDE_UI_FILE"}'
const token = 'ui-server-token'

let port = 0
let server: ReturnType<typeof serve>

function rawGet(urlPath: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, path: urlPath, method: 'GET', headers }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end()
  })
}

beforeAll(async () => {
  const base = mkdtempSync(path.join(tmpdir(), 'premisa-ui-'))
  const ui = path.join(base, 'ui')
  mkdirSync(ui)
  writeFileSync(path.join(ui, 'index.html'), marker)
  writeFileSync(path.join(ui, 'app.js'), 'INSIDE_UI')
  writeFileSync(path.join(base, 'package.json'), outside)
  const app = createApp(base, {
    format: { version: 1, supported: 1, state: 'current', migrated: false, backup: null },
    uiDir: ui,
    token,
  })
  server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 })
  await new Promise<void>((resolve) => server.once('listening', resolve))
  port = (server.address() as AddressInfo).port
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
})

describe('static ui', () => {
  it('serves files from the ui directory', async () => {
    const page = await rawGet('/')
    const script = await rawGet('/app.js')
    expect(page.status).toBe(200)
    expect(page.body).toBe(marker)
    expect(script.status).toBe(200)
    expect(script.body).toBe('INSIDE_UI')
  })

  it('rejects a foreign host or origin on a static route', async () => {
    const host = await rawGet('/', { host: 'evil.example' })
    const origin = await rawGet('/', { origin: 'https://evil.example' })
    expect(host.status).toBe(403)
    expect(origin.status).toBe(403)
  })

  it('returns JSON 401 for /api without a token and JSON 404 with the session token', async () => {
    const denied = await rawGet('/api/does-not-exist')
    expect(denied.status).toBe(401)
    expect(denied.body).toContain('"code":"unauthorized"')
    expect(denied.body).not.toContain('UI_MARKER')

    const missing = await rawGet('/api/does-not-exist', { 'x-premisa-token': token })
    expect(missing.status).toBe(404)
    expect(missing.body).toContain('"code":"not-found"')
    expect(missing.body).not.toContain('UI_MARKER')
  })

  it('does not serve a file outside the ui directory for /../package.json', async () => {
    const response = await rawGet('/../package.json')
    expect(response.body).not.toContain('OUTSIDE_UI_FILE')
    expect(response.body).not.toContain('"name": "@premisa/cli"')
    if (response.status === 200) expect(response.body).toContain('UI_MARKER')
    else expect(response.status).toBe(404)
  })

  it('does not serve a file outside the ui directory for /%2e%2e/package.json', async () => {
    const response = await rawGet('/%2e%2e/package.json')
    expect(response.body).not.toContain('OUTSIDE_UI_FILE')
    expect(response.body).not.toContain('"name": "@premisa/cli"')
    if (response.status === 200) expect(response.body).toContain('UI_MARKER')
    else expect(response.status).toBe(404)
  })
})
