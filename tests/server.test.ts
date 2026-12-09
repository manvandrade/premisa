import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { listenConfig } from '../src/server/listen'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function copyProject(name: string): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-server-')), 'project')
  cpSync(path.join(fixtures, name), dir, { recursive: true })
  return dir
}

describe('listenConfig', () => {
  it('listens on 127.0.0.1 and uses PREMISA_PORT', () => {
    expect(listenConfig({ HOST: '0.0.0.0', hostname: '0.0.0.0' })).toEqual({
      hostname: '127.0.0.1',
      port: 4319,
    })
    expect(listenConfig({ PREMISA_PORT: '4400' })).toEqual({ hostname: '127.0.0.1', port: 4400 })
  })
})

describe('premisa api', () => {
  it('lists Box Hyrox items and keeps issues beside them', async () => {
    const app = createApp(copyProject('box-hyrox'))
    const response = await app.request('/api/items')
    const body = (await response.json()) as {
      items: Array<Record<string, string>>
      issues: unknown[]
    }

    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
    expect(body.items.map((item) => item.id)).toEqual(['AR-005', 'BR-003', 'DT-001', 'DT-003', 'HR-007'])
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(['id', 'source', 'status', 'title', 'type'])
    expect(body.items.find((item) => item.id === 'DT-003')?.status).toBe('propuesto')
    expect(body.issues).toEqual([])
  })

  it('returns index counts by type and status', async () => {
    const app = createApp(copyProject('box-hyrox'))
    const response = await app.request('/api/summary')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      byType: { BR: 1, AR: 1, DT: 2, HR: 1 },
      byStatus: { propuesto: 1, confirmado: 4 },
    })
  })

  it('confirms a proposed item and rejects a second confirm', async () => {
    const dir = copyProject('box-hyrox')
    const app = createApp(dir)
    const file = path.join(dir, '.context', 'items', 'DT-003.md')

    const first = await app.request('/api/items/DT-003/confirm', { method: 'POST' })
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ id: 'DT-003', status: 'confirmado' })
    expect(readFileSync(file, 'utf8')).toContain('status: confirmado')

    const beforeSecond = readFileSync(file)
    const second = await app.request('/api/items/DT-003/confirm', { method: 'POST' })
    expect(second.status).toBe(409)
    expect(await second.json()).toMatchObject({ code: 'already-confirmed' })
    expect(readFileSync(file).equals(beforeSecond)).toBe(true)
  })

  it('returns 404 when the id does not exist or is invalid', async () => {
    const app = createApp(copyProject('box-hyrox'))

    const missing = await app.request('/api/items/BR-999/confirm', { method: 'POST' })
    expect(missing.status).toBe(404)
    expect(await missing.json()).toMatchObject({ code: 'not-found' })

    const invalid = await app.request('/api/items/BR-99/confirm', { method: 'POST' })
    expect(invalid.status).toBe(404)
    expect(await invalid.json()).toMatchObject({ code: 'invalid-id' })
  })

  it('returns 400 when the item file is invalid', async () => {
    const dir = copyProject('box-hyrox')
    writeFileSync(path.join(dir, '.context', 'items', 'BR-008.md'), 'not an item\n')
    const response = await createApp(dir).request('/api/items/BR-008/confirm', { method: 'POST' })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'invalid-file' })
  })

  it('returns issues for a broken project', async () => {
    const app = createApp(copyProject(path.join('broken', 'dangling-related')))
    const response = await app.request('/api/items')
    const body = (await response.json()) as { issues: Array<{ file: string; message: string }> }

    expect(response.status).toBe(200)
    expect(body.issues.length).toBeGreaterThan(0)
    expect(body.issues[0]?.file).toContain('BR-010.md')
    expect(body.issues[0]?.message).toContain('DT-999')
  })
})
