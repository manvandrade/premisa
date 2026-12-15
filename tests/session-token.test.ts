import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureSessionToken } from '../src/ui/lib/api'
import { createApp } from '../src/server/app'
import { createSessionToken } from '../src/server/token'
import { copyProject } from './helpers/fixtures'

describe('session token', () => {
  it('is 32 random bytes encoded as base64url', () => {
    const token = createSessionToken()
    expect(Buffer.from(token, 'base64url')).toHaveLength(32)
    expect(token).not.toBe(createSessionToken())
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('stores the token from the url and removes it with history.replaceState', () => {
    let stored: string | null = null
    let nextUrl = ''
    let replacedState: unknown
    const history = {
      state: { screen: 'board' },
      replaceState(state: unknown, _title: string, url?: string | URL | null) {
        replacedState = state
        nextUrl = String(url)
      },
    }
    captureSessionToken({ pathname: '/tablero', search: '?x=1&token=abc', hash: '#item' }, history, {
      getItem: () => stored,
      setItem: (_key: string, value: string) => {
        stored = value
      },
    })

    expect(stored).toBe('abc')
    expect(replacedState).toEqual({ screen: 'board' })
    expect(nextUrl).toBe('/tablero?x=1#item')
  })

  it('answers 401 without a token, 401 with a bad token, 200 with the session token and 403 for a foreign host', async () => {
    const token = createSessionToken()
    const app = createApp(copyProject(), { token })
    const noToken = await app.request('/api/items')
    const bad = await app.request('/api/items', { headers: { 'x-premisa-token': 'not-the-token' } })
    const short = await app.request('/api/items', { headers: { 'x-premisa-token': token.slice(0, -1) } })
    const good = await app.request('/api/items', { headers: { 'x-premisa-token': token, host: '127.0.0.1:4319' } })
    const foreign = await app.request('/api/items', { headers: { host: 'evil.example', 'x-premisa-token': token } })
    const foreignAnonymous = await app.request('/api/items', { headers: { host: 'evil.example' } })

    expect(noToken.status).toBe(401)
    expect(noToken.headers.get('content-type')).toContain('application/json')
    expect(await noToken.json()).toEqual({ code: 'unauthorized', message: 'Invalid session token' })
    expect(JSON.stringify(await bad.clone().json())).not.toContain('not-the-token')
    expect(bad.status).toBe(401)
    expect(await bad.json()).toEqual({ code: 'unauthorized', message: 'Invalid session token' })
    expect(short.status).toBe(401)
    expect(good.status).toBe(200)
    expect(foreign.status).toBe(403)
    expect(foreignAnonymous.status).toBe(403)
    expect(await foreign.json()).toMatchObject({ code: 'forbidden' })
  })

  it('serves static files without a token', async () => {
    const ui = mkdtempSync(path.join(tmpdir(), 'premisa-ui-'))
    writeFileSync(path.join(ui, 'index.html'), 'PAGE')
    const token = createSessionToken()
    const app = createApp(copyProject(), {
      token,
      uiDir: ui,
      format: { version: 1, supported: 1, state: 'current', migrated: false, backup: null },
    })

    const page = await app.request('/')
    const denied = await app.request('/api/status')
    const allowed = await app.request('/api/status', { headers: { 'x-premisa-token': token } })

    expect(page.status).toBe(200)
    expect(await page.text()).toContain('PAGE')
    expect(denied.status).toBe(401)
    expect(allowed.status).toBe(200)
  })
})
