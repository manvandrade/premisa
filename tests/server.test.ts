import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MAX_SOURCE_BYTES, runCheck } from '../src/core/index'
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
    expect(() => listenConfig({ PREMISA_PORT: '0' })).toThrow('Invalid PREMISA_PORT: 0')
    expect(() => listenConfig({ PREMISA_PORT: 'no' })).toThrow('Invalid PREMISA_PORT: no')
  })
})

describe('premisa api', () => {
  it('rejects a foreign host on GET and accepts the local host', async () => {
    const app = createApp(copyProject('test-project'))
    const local = await app.request('/api/items', { headers: { host: '127.0.0.1:4319' } })
    const foreign = await app.request('/api/items', { headers: { host: 'evil.example:4319' } })

    expect(local.status).toBe(200)
    expect(foreign.status).toBe(403)
  })

  it('reports format status without migrating', async () => {
    const dir = copyProject('test-project')
    const app = createApp(dir)
    const response = await app.request('/api/status')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      format: { version: 0, supported: 1, state: 'behind', migrated: false, backup: null },
    })
    expect(existsSync(path.join(dir, '.context', '.backups'))).toBe(false)

    const started = createApp(dir, {
      format: { version: 1, supported: 1, state: 'current', migrated: true, backup: '.context/.backups/2026-12-13T21-00-00-format-0' },
    })
    const startup = await started.request('/api/status', { headers: { host: '127.0.0.1:4319' } })
    expect(startup.status).toBe(200)
    expect(await startup.json()).toEqual({
      format: { version: 1, supported: 1, state: 'current', migrated: true, backup: '.context/.backups/2026-12-13T21-00-00-format-0' },
    })
  })

  it('lists test-project items and keeps issues beside them', async () => {
    const app = createApp(copyProject('test-project'))
    const response = await app.request('/api/items')
    const body = (await response.json()) as {
      items: Array<Record<string, string>>
      issues: unknown[]
    }

    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
    expect(body.items.map((item) => item.id)).toEqual([
      'AR-001',
      'AR-002',
      'AR-003',
      'AR-004',
      'AR-005',
      'BR-001',
      'BR-002',
      'BR-003',
      'BR-004',
      'DT-001',
      'DT-002',
      'DT-003',
      'HR-001',
      'HR-002',
      'HR-003',
    ])
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(['id', 'source', 'status', 'title', 'type'])
    expect(body.items.find((item) => item.id === 'DT-003')?.status).toBe('propuesto')
    expect(body.issues).toEqual([
      expect.objectContaining({ line: 4, code: 'invalid', message: 'when: Invalid when' }),
    ])
  })

  it('returns the board view for the project shell', async () => {
    const app = createApp(copyProject('test-project'))
    const response = await app.request('/api/board')
    const body = (await response.json()) as {
      project: string
      layers: string[]
      items: Array<{ id: string; traced: boolean; when?: string; layer?: string; fields?: unknown[] }>
      summary: { byStatus: { propuesto: number; confirmado: number } }
    }

    expect(response.status).toBe(200)
    expect(body.project).toBe('Test Project')
    expect(body.layers).toEqual(['Frontend', 'API', 'MongoDB'])
    expect(body.items.map((item) => item.id)).toEqual([
      'AR-001',
      'AR-002',
      'AR-003',
      'AR-004',
      'AR-005',
      'BR-001',
      'BR-002',
      'BR-003',
      'BR-004',
      'DT-001',
      'DT-002',
      'DT-003',
      'HR-001',
      'HR-002',
      'HR-003',
    ])
    expect(body.items.find((item) => item.id === 'BR-003')?.when).toContain('membresía')
    expect(body.items.find((item) => item.id === 'AR-002')?.layer).toBe('API')
    expect(body.items.find((item) => item.id === 'DT-001')?.fields).toHaveLength(4)
    expect(body.items.every((item) => item.traced)).toBe(true)
    expect(body.summary.byStatus).toEqual({ propuesto: 2, confirmado: 13 })
  })

  it('saves settings into config.yml', async () => {
    const app = createApp(copyProject('test-project'))
    const response = await app.request('/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Box Hyrox',
        language: 'es',
        layers: ['Frontend', 'API'],
        destinations: { speckit: true, agents: false, claude: true },
        idPrefixes: { BR: 'RN', AR: 'AR', DT: 'DT', HR: 'HR' },
        product: 'App de reservas de Box Hyrox',
      }),
    })
    const board = await app.request('/api/board')
    const body = (await board.json()) as {
      project: string
      product: string
      layers: string[]
      destinations: { speckit: boolean; agents: boolean; claude: boolean }
      idPrefixes: { BR: string; AR: string; DT: string; HR: string }
    }

    expect(response.status).toBe(200)
    expect(body.project).toBe('Box Hyrox')
    expect(body.layers).toEqual(['Frontend', 'API'])
    expect(body.destinations).toEqual({ speckit: true, agents: false, claude: true })
    expect(body.idPrefixes).toEqual({ BR: 'RN', AR: 'AR', DT: 'DT', HR: 'HR' })
    expect(body.product).toBe('App de reservas de Box Hyrox')
  })

  it('refuses a product that is not text or is too long', async () => {
    const app = createApp(copyProject('test-project'))
    const post = (product: unknown) =>
      app.request('/api/config', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Box Hyrox', language: 'es', layers: [], destinations: { speckit: true, agents: true, claude: false }, product }),
      })
    expect((await post(3)).status).toBe(400)
    expect((await post('x'.repeat(4001))).status).toBe(400)
  })

  it('discards a proposed item and refuses a confirmed one', async () => {
    const dir = copyProject('test-project')
    const app = createApp(dir)
    const proposed = path.join(dir, '.context', 'items', 'DT-003.md')
    const confirmed = path.join(dir, '.context', 'items', 'BR-003.md')
    const before = readFileSync(confirmed)

    const removed = await app.request('/api/items/DT-003', { method: 'DELETE' })
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ id: 'DT-003', discarded: true })
    expect(existsSync(proposed)).toBe(false)

    const kept = await app.request('/api/items/BR-003', { method: 'DELETE' })
    expect(kept.status).toBe(409)
    expect(await kept.json()).toMatchObject({ code: 'confirmed' })
    expect(readFileSync(confirmed).equals(before)).toBe(true)
  })

  it('returns index counts by type and status', async () => {
    const app = createApp(copyProject('test-project'))
    const response = await app.request('/api/summary')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      byType: { BR: 4, AR: 5, DT: 3, HR: 3 },
      byStatus: { propuesto: 2, confirmado: 13 },
    })
  })

  it('confirms a proposed item and rejects a second confirm', async () => {
    const dir = copyProject('test-project')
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
    const app = createApp(copyProject('test-project'))

    const missing = await app.request('/api/items/BR-999/confirm', { method: 'POST' })
    expect(missing.status).toBe(404)
    expect(await missing.json()).toMatchObject({ code: 'not-found' })

    const invalid = await app.request('/api/items/BR-99/confirm', { method: 'POST' })
    expect(invalid.status).toBe(404)
    expect(await invalid.json()).toMatchObject({ code: 'invalid-id' })
  })

  it('returns 400 when the item file is invalid', async () => {
    const dir = copyProject('test-project')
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
    const dir = copyProject('test-project')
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
    const dir = copyProject('test-project')
    const app = createApp(dir)
    const file = path.join(dir, '.context', 'items', 'BR-009.md')

    const response = await app.request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-009',
        type: 'BR',
        title: 'La clase de prueba no exige membresía',
        status: 'confirmado',
        when: 'El socio no tiene membresía',
        then: 'Permitir la clase de prueba',
        source: 'sources/reglas-box.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ id: 'BR-009', status: 'propuesto' })
    expect(readFileSync(file, 'utf8')).toContain('status: propuesto')
    expect(readFileSync(file, 'utf8')).not.toContain('confirmado')
  })

  it('returns 409 when the item id already exists', async () => {
    const dir = copyProject('test-project')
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
        source: 'sources/reglas-box.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'already-exists' })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('returns 400 for an invalid item and does not create a file', async () => {
    const dir = copyProject('test-project')
    const file = path.join(dir, '.context', 'items', 'BR-009.md')

    const response = await createApp(dir).request('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        id: 'BR-009',
        type: 'BR',
        title: 'Incompleta',
        status: 'propuesto',
        when: 'cuando',
        source: 'sources/reglas-box.md#L2',
      }),
      headers: { 'content-type': 'application/json' },
    })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'invalid' })
    expect(existsSync(file)).toBe(false)
  })

  it('returns 400 when the source is missing or the line is past the end', async () => {
    const dir = copyProject('test-project')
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
      body: JSON.stringify({ ...item, id: 'BR-006', source: 'sources/reglas-box.md#L9999' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(tooLong.status).toBe(400)
    expect(await tooLong.json()).toMatchObject({ code: 'source-line' })
    expect(existsSync(longFile)).toBe(false)
  })

  it('saves a source, creates an item by hand and confirms it', async () => {
    const dir = copyProject('test-project')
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
        id: 'BR-009',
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

    const confirmed = await app.request('/api/items/BR-009/confirm', { method: 'POST' })
    expect(confirmed.status).toBe(200)

    const file = path.join(dir, '.context', 'items', 'BR-009.md')
    expect(readFileSync(file, 'utf8')).toContain('status: confirmado')
    const check = runCheck(dir)
    expect(check.issues.map((issue) => path.basename(issue.file))).toEqual(['HR-004.md'])
  })

  it('lists markdown sources and the configured layers', async () => {
    const app = createApp(copyProject('test-project'))

    const sources = await app.request('/api/sources')
    expect(sources.status).toBe(200)
    expect(await sources.json()).toEqual({
      sources: ['harness.md', 'modelo-datos.md', 'notas-arquitectura.md', 'notas-reservas.md', 'reglas-box.md'],
    })

    const config = await app.request('/api/config')
    expect(config.status).toBe(200)
    expect(await config.json()).toEqual({
      layers: ['Frontend', 'API', 'MongoDB'],
      idPrefixes: { BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' },
    })
  })

  it('creates .context and refuses to replace it', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'premisa-init-'))
    const app = createApp(dir)

    const created = await app.request('/api/context', { method: 'POST' })
    expect(created.status).toBe(201)
    expect(existsSync(path.join(dir, '.context', 'items'))).toBe(true)
    expect(existsSync(path.join(dir, '.context', 'sources'))).toBe(true)
    expect(readFileSync(path.join(dir, '.context', 'config.yml'), 'utf8')).toBe('format_version: 1\nlayers: []\n')
    expect(readFileSync(path.join(dir, '.context', '.gitignore'), 'utf8')).toBe('.backups/\n')

    writeFileSync(path.join(dir, '.context', 'config.yml'), 'layers:\n  - API\n')
    const again = await app.request('/api/context', { method: 'POST' })
    const body = (await again.json()) as { message: string }

    expect(again.status).toBe(409)
    expect(body.message).toContain('already exists')
    expect(readFileSync(path.join(dir, '.context', 'config.yml'), 'utf8')).toBe('layers:\n  - API\n')
  })

  it('rejects an unreadable config', async () => {
    const dir = copyProject('test-project')
    writeFileSync(path.join(dir, '.context', 'config.yml'), 'layers: [\n')

    const response = await createApp(dir).request('/api/config')

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'invalid' })
  })

  it('builds a prompt for a saved source and rejects a bad path or a missing file', async () => {
    const app = createApp(copyProject('test-project'))

    const created = await app.request('/api/prompt', {
      method: 'POST',
      body: JSON.stringify({ sourcePath: 'sources/reglas-box.md' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(created.status).toBe(200)
    const body = (await created.json()) as { prompt: string }
    expect(body.prompt).toContain('sources/reglas-box.md')
    expect(body.prompt).toContain('- BR-001')
    expect(body.prompt).toContain('- Frontend')

    const invalid = await app.request('/api/prompt', {
      method: 'POST',
      body: JSON.stringify({ sourcePath: '../reglas-box.md' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({ code: 'invalid-name' })

    const missing = await app.request('/api/prompt', {
      method: 'POST',
      body: JSON.stringify({ sourcePath: 'sources/no-esta.md' }),
      headers: { 'content-type': 'application/json' },
    })
    expect(missing.status).toBe(400)
    expect(await missing.json()).toMatchObject({ code: 'missing-source' })

    const broken = await app.request('/api/prompt', {
      method: 'POST',
      body: 'no-json',
      headers: { 'content-type': 'application/json' },
    })
    expect(broken.status).toBe(400)
    expect(await broken.json()).toMatchObject({ code: 'invalid' })
  })

  it('rejects a source that is not text or is larger than 512 KiB', async () => {
    const app = createApp(copyProject('test-project'))

    const text = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: 'notas.md', content: 1 }),
      headers: { 'content-type': 'application/json' },
    })
    expect(text.status).toBe(400)
    expect(await text.json()).toMatchObject({ code: 'invalid-content' })

    const large = await app.request('/api/sources', {
      method: 'POST',
      body: JSON.stringify({ name: 'grande.md', content: 'a'.repeat(MAX_SOURCE_BYTES + 1) }),
      headers: { 'content-type': 'application/json' },
    })
    expect(large.status).toBe(413)
    expect(await large.json()).toMatchObject({ code: 'too-large' })
  })

  it('reads empty exports and writes only the marked block of the chosen files', async () => {
    const dir = copyProject('test-project')
    const app = createApp(dir)
    writeFileSync(path.join(dir, 'AGENTS.md'), 'Usa pnpm. No subas archivos .env.\n\n<!-- premisa:start -->\n- viejo\n<!-- premisa:end -->\n')

    const before = await app.request('/api/exports')
    expect(before.status).toBe(200)
    expect(await before.json()).toMatchObject({
      agents: expect.stringContaining('viejo'),
      constitution: null,
      brief: null,
    })

    const written = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['agents', 'constitution', 'brief'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(written.status).toBe(200)
    expect(await written.json()).toEqual({ written: ['agents', 'constitution', 'brief'] })

    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(agents).toContain('Usa pnpm. No subas archivos .env.')
    expect(agents).toContain('Contexto de producto y reglas de negocio: ver `.context/brief.md`')
    expect(agents).toContain('### HR-001 Lint sin errores')
    expect(agents).toContain('- Comando: `pnpm lint`')
    expect(agents).not.toContain('AR-001')
    expect(agents).not.toContain('viejo')
    expect(agents).not.toContain('Cancelación tardía')
    expect(agents).not.toContain('HR-004')

    // must → constitution; should (or no severity) → brief, which references the must ids.
    const constitution = readFileSync(path.join(dir, '.specify', 'memory', 'constitution.md'), 'utf8')
    expect(constitution.startsWith('# Constitution\n')).toBe(true)
    expect(constitution).toContain('### AR-001 Solo presentación: no aplica reglas de negocio')
    expect(constitution).toContain('- Capa: Frontend')
    expect(constitution).toContain('El frontend no decide si una reserva es válida.')
    expect(constitution).toContain('### BR-001 Choque de horario')
    expect(constitution).toContain('- Entonces: Rechazar por choque de horario')
    expect(constitution).toContain('### DT-001 Socio')
    expect(constitution).toContain('- membresia_vence: fecha')
    expect(constitution).not.toContain('## Calidad')

    const brief = readFileSync(path.join(dir, '.context', 'brief.md'), 'utf8')
    expect(brief).toContain('### BR-003 ')
    expect(brief).toContain('### DT-002 ')
    expect(brief).not.toContain('### BR-001')
    expect(brief).toContain('(no se repiten aquí): BR-001, BR-002, AR-001, AR-002, DT-001.')
    expect(brief).not.toContain('Cancelación tardía')
    expect(brief).not.toContain('### DT-003')

    const again = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['agents'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ written: [] })
    expect(readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')).toBe(agents)
  })

  it('refuses to write a document whose destination is off in config.yml', async () => {
    const dir = copyProject('test-project')
    const configFile = path.join(dir, '.context', 'config.yml')
    writeFileSync(configFile, readFileSync(configFile, 'utf8').replace('speckit: true', 'speckit: false'))
    const app = createApp(dir)

    const refused = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['agents', 'brief'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(refused.status).toBe(403)
    expect(await refused.json()).toMatchObject({ code: 'destination-disabled', file: 'brief' })
    expect(existsSync(path.join(dir, 'AGENTS.md'))).toBe(false)
    expect(existsSync(path.join(dir, '.context', 'brief.md'))).toBe(false)

    const allowed = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['agents'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(allowed.status).toBe(200)
    expect(await allowed.json()).toEqual({ written: ['agents'] })
  })

  it('can include proposed items and refuses broken markers without writing', async () => {
    const dir = copyProject('test-project')
    const app = createApp(dir)

    const proposed = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['brief'], includeProposed: true }),
      headers: { 'content-type': 'application/json' },
    })
    expect(proposed.status).toBe(200)
    const brief = readFileSync(path.join(dir, '.context', 'brief.md'), 'utf8')
    expect(brief).toContain('### BR-004 Cancelación tardía')
    expect(brief).toContain('### DT-003 Reserva')
    expect(brief).toContain('- Relaciones: DT-001 (1-N), DT-002 (1-N)')
    expect(existsSync(path.join(dir, 'AGENTS.md'))).toBe(false)

    const brokenDir = copyProject('test-project')
    const broken = createApp(brokenDir)
    const agentsFile = path.join(brokenDir, 'AGENTS.md')
    writeFileSync(agentsFile, '<!-- premisa:start -->\n')
    const refused = await broken.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['agents', 'constitution'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(refused.status).toBe(400)
    expect(await refused.json()).toMatchObject({ code: 'invalid-markers', file: 'agents' })
    expect(readFileSync(agentsFile, 'utf8')).toBe('<!-- premisa:start -->\n')
    expect(existsSync(path.join(brokenDir, '.specify', 'memory', 'constitution.md'))).toBe(false)

    const invalid = await app.request('/api/exports', {
      method: 'POST',
      body: JSON.stringify({ files: ['../AGENTS.md'], includeProposed: false }),
      headers: { 'content-type': 'application/json' },
    })
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({ code: 'invalid' })
  })
})
