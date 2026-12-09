import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { runCheck } from '../src/core/index'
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

  it('saves a source, rejects a duplicate and an invalid name', async () => {
    const dir = copyProject('box-hyrox')
    const app = createApp(dir)

    const created = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: 'Clase de prueba', content: 'La clase de prueba no exige membresía.\n' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(created.status).toBe(201)
    expect(await created.json()).toEqual({ name: 'clase-de-prueba.md', path: 'sources/clase-de-prueba.md' })

    const file = path.join(dir, '.context', 'sources', 'clase-de-prueba.md')
    const before = readFileSync(file)
    const duplicate = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: 'clase-de-prueba.md', content: 'otro\n' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(duplicate.status).toBe(409)
    expect(await duplicate.json()).toMatchObject({ code: 'already-exists' })
    expect(readFileSync(file).equals(before)).toBe(true)

    const invalid = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: '!!!', content: 'no' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({ code: 'invalid-name' })
  })

  it('creates a proposed item even when the body asks for confirmado', async () => {
    const dir = copyProject('box-hyrox')
    const app = createApp(dir)
    const file = path.join(dir, '.context', 'items', 'BR-004.md')

    const response = await app.request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-004',
        type: 'BR',
        title: 'La clase de prueba no exige membresía',
        status: 'confirmado',
        when: 'El socio no tiene membresía',
        then: 'Permitir la clase de prueba',
        source: 'sources/notas-coaches.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ id: 'BR-004', status: 'propuesto' })
    expect(readFileSync(file, 'utf8')).toContain('status: propuesto')
    expect(readFileSync(file, 'utf8')).not.toContain('confirmado')
  })

  it('returns 409 when the item id already exists', async () => {
    const dir = copyProject('box-hyrox')
    const file = path.join(dir, '.context', 'items', 'BR-003.md')
    const before = readFileSync(file)

    const response = await createApp(dir).request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-003',
        type: 'BR',
        title: 'Otra',
        status: 'propuesto',
        when: 'cuando',
        then: 'entonces',
        source: 'sources/notas-coaches.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'already-exists' })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('returns 400 for an invalid item and does not create a file', async () => {
    const dir = copyProject('box-hyrox')
    const file = path.join(dir, '.context', 'items', 'BR-004.md')

    const response = await createApp(dir).request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-004',
        type: 'BR',
        title: 'Incompleta',
        status: 'propuesto',
        when: 'cuando',
        source: 'sources/notas-coaches.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'invalid' })
    expect(existsSync(file)).toBe(false)
  })

  it('returns 400 when the source is missing or the line is past the end', async () => {
    const dir = copyProject('box-hyrox')
    const app = createApp(dir)
    const missingFile = path.join(dir, '.context', 'items', 'BR-005.md')
    const longFile = path.join(dir, '.context', 'items', 'BR-006.md')
    const item = {
      type: 'BR',
      title: 'Fuente mala',
      status: 'propuesto',
      when: 'cuando',
      then: 'entonces',
    }

    const missing = await app.request('/api/items', {
      method: 'POST',
      body: JSON.stringify({ ...item, id: 'BR-005', source: 'sources/no-esta.md#L1' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(missing.status).toBe(400)
    expect(await missing.json()).toMatchObject({ code: 'missing-source' })
    expect(existsSync(missingFile)).toBe(false)

    const tooLong = await app.request('/api/items', {
      method: 'POST',
      body: JSON.stringify({ ...item, id: 'BR-006', source: 'sources/notas-coaches.md#L9999' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(tooLong.status).toBe(400)
    expect(await tooLong.json()).toMatchObject({ code: 'source-line' })
    expect(existsSync(longFile)).toBe(false)
  })

  it('saves a source, creates an item by hand and confirms it', async () => {
    const dir = copyProject('box-hyrox')
    const app = createApp(dir)

    const saved = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: 'Clase de prueba', content: 'La clase de prueba no exige membresía.\n' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(saved.status).toBe(201)
    const { path: sourcePath } = (await saved.json()) as { path: string }

    const created = await app.request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-004',
        type: 'BR',
        title: 'La clase de prueba no exige membresía',
        status: 'confirmado',
        when: 'El socio no tiene membresía',
        then: 'Permitir la clase de prueba',
        source: `${sourcePath}#L1`,
      }),
      headers: { 'content-type': 'application/json' },
    })
    expect(created.status).toBe(201)

    const confirmed = await app.request('/api/items/BR-004/confirm', { method: 'POST' })
    expect(confirmed.status).toBe(200)

    const file = path.join(dir, '.context', 'items', 'BR-004.md')
    expect(readFileSync(file, 'utf8')).toContain('status: confirmado')
    expect(runCheck(dir).exitCode).toBe(0)
  })
})
