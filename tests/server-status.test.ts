import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RESTORE_WINDOW_MS } from '../src/server/app'
import { createApp } from './helpers/api-app'
import { itemFile } from '../src/core/paths'
import { copyProject } from './helpers/fixtures'

const json = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PATCH /api/items/:id/status', () => {
  it('confirms and undoes leaving the file byte for byte identical', async () => {
    const dir = copyProject()
    const app = createApp(dir)
    const original = readFileSync(itemFile(dir, 'DT-002'))

    const confirm = await app.request('/api/items/DT-002/status', json('PATCH', { status: 'confirmado' }))
    expect(confirm.status).toBe(200)
    expect(await confirm.json()).toEqual({ id: 'DT-002', status: 'confirmado', previous: 'propuesto' })

    const undo = await app.request('/api/items/DT-002/status', json('PATCH', { status: 'propuesto' }))
    expect(undo.status).toBe(200)
    expect(readFileSync(itemFile(dir, 'DT-002')).equals(original)).toBe(true)
  })

  it('sends a confirmed item back to review with a reason', async () => {
    const dir = copyProject()
    const app = createApp(dir)
    const response = await app.request('/api/items/BR-001/status', json('PATCH', { status: 'propuesto', review_note: 'Plan nuevo' }))

    expect(response.status).toBe(200)
    expect(readFileSync(itemFile(dir, 'BR-001'), 'utf8')).toMatch(/^status: propuesto\nreview_note: "Plan nuevo"$/m)
    const board = (await (await app.request('/api/board')).json()) as { items: Array<{ id: string; reviewNote?: string }> }
    expect(board.items.find((item) => item.id === 'BR-001')?.reviewNote).toBe('Plan nuevo')
  })

  it('rejects invalid transitions and bodies', async () => {
    const app = createApp(copyProject())
    expect((await app.request('/api/items/BR-001/status', json('PATCH', { status: 'confirmado' }))).status).toBe(409)
    expect((await app.request('/api/items/BR-099/status', json('PATCH', { status: 'confirmado' }))).status).toBe(404)
    expect((await app.request('/api/items/BR-003/status', json('PATCH', { status: 'borrado' }))).status).toBe(400)
    expect((await app.request('/api/items/DT-002/status', json('PATCH', { status: 'confirmado', review_note: 'x' }))).status).toBe(400)
    expect((await app.request('/api/items/BR-003/status', json('PATCH', { status: 'propuesto', review_note: 3 }))).status).toBe(400)
  })

  it('refuses writes from another origin or host', async () => {
    const dir = copyProject()
    const app = createApp(dir)
    const before = readFileSync(itemFile(dir, 'DT-002'), 'utf8')

    const foreign = await app.request('/api/items/DT-002/status', json('PATCH', { status: 'confirmado' }, { origin: 'https://evil.example' }))
    const rebound = await app.request('/api/items/DT-002/status', json('PATCH', { status: 'confirmado' }, { host: 'evil.example:4319' }))
    const local = await app.request('/api/items/DT-002/status', json('PATCH', { status: 'confirmado' }, { origin: 'http://127.0.0.1:5173', host: '127.0.0.1:4319' }))

    expect(foreign.status).toBe(403)
    expect(rebound.status).toBe(403)
    expect(local.status).toBe(200)
    expect(before).toContain('status: propuesto')
  })
})

describe('PATCH /api/items/status', () => {
  it('changes a batch atomically', async () => {
    const dir = copyProject()
    const app = createApp(dir)

    const failed = await app.request('/api/items/status', json('PATCH', { ids: ['DT-002', 'BR-001'], status: 'confirmado' }))
    expect(failed.status).toBe(409)
    expect(await failed.json()).toMatchObject({ id: 'BR-001', code: 'unchanged' })
    expect(readFileSync(itemFile(dir, 'DT-002'), 'utf8')).toContain('status: propuesto')

    const back = await app.request('/api/items/status', json('PATCH', { ids: ['BR-001', 'BR-002'], status: 'propuesto', review_note: 'Cambió el reglamento' }))
    expect(back.status).toBe(200)
    expect(await back.json()).toEqual({ ids: ['BR-001', 'BR-002'], status: 'propuesto' })
    expect(readFileSync(itemFile(dir, 'BR-002'), 'utf8')).toContain('review_note: "Cambió el reglamento"')
  })

  it('rejects empty, duplicated or malformed ids', async () => {
    const app = createApp(copyProject())
    expect((await app.request('/api/items/status', json('PATCH', { ids: [], status: 'confirmado' }))).status).toBe(400)
    expect((await app.request('/api/items/status', json('PATCH', { ids: ['DT-002', 'DT-002'], status: 'confirmado' }))).status).toBe(400)
    expect((await app.request('/api/items/status', json('PATCH', { ids: ['../x'], status: 'confirmado' }))).status).toBe(404)
  })
})

describe('POST /api/items/:id/restore', () => {
  it('restores a discarded item with the same bytes', async () => {
    const dir = copyProject()
    const app = createApp(dir)
    const original = readFileSync(itemFile(dir, 'DT-002'))

    expect((await app.request('/api/items/DT-002', { method: 'DELETE' })).status).toBe(200)
    expect(existsSync(itemFile(dir, 'DT-002'))).toBe(false)

    const restored = await app.request('/api/items/DT-002/restore', { method: 'POST' })
    expect(restored.status).toBe(200)
    expect(readFileSync(itemFile(dir, 'DT-002')).equals(original)).toBe(true)
    expect((await app.request('/api/items/DT-002/restore', { method: 'POST' })).status).toBe(410)
  })

  it('stops restoring once the window has passed', async () => {
    vi.useFakeTimers()
    const app = createApp(copyProject())
    await app.request('/api/items/DT-002', { method: 'DELETE' })
    vi.advanceTimersByTime(RESTORE_WINDOW_MS + 1)
    expect((await app.request('/api/items/DT-002/restore', { method: 'POST' })).status).toBe(410)
  })
})
