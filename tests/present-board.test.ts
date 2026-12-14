import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { presentBoard } from '../src/core/present-board'
import { briefFile } from '../src/core/paths'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

describe('presentBoard', () => {
  it('names Test Project from the directory and keeps the preview fields', () => {
    const board = presentBoard(path.join(fixtures, 'test-project'))
    const business = board.items.find((item) => item.id === 'BR-003')
    const architecture = board.items.find((item) => item.id === 'AR-005')
    const member = board.items.find((item) => item.id === 'DT-001')
    const reservation = board.items.find((item) => item.id === 'DT-003')

    expect(board.reviewer.name === null || board.reviewer.name.length > 0).toBe(true)
    expect(board.reviewer.email === null || board.reviewer.email.length > 0).toBe(true)
    expect(board.project).toBe('Test Project')
    expect(board.layers).toEqual(['Frontend', 'API', 'MongoDB'])
    expect(board.destinations).toEqual({ speckit: true, agents: true, claude: false })
    expect(board.idPrefixes).toEqual({ BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' })
    expect(board.summary).toEqual({
      byType: { BR: 4, AR: 5, DT: 3, HR: 3 },
      byStatus: { propuesto: 2, confirmado: 13 },
    })
    expect(business).toMatchObject({
      status: 'confirmado',
      traced: true,
      when: 'La membresía del socio está vencida',
      then: 'Rechazar la reserva y pedir renovación',
    })
    expect(board.items.find((item) => item.id === 'AR-002')?.layer).toBe('API')
    expect(architecture?.stance).toBe('evitar')
    expect(board.items.find((item) => item.id === 'HR-002')?.when).toBe('tarea')
    for (const entry of board.activity) {
      expect(entry.author.length).toBeGreaterThan(0)
      expect(Number.isFinite(Date.parse(entry.at))).toBe(true)
      expect(entry.summary.startsWith(entry.author)).toBe(true)
    }
    expect(member?.fields?.map((field) => field.name)).toEqual(['id', 'nombre', 'email', 'membresia_vence'])
    expect(reservation?.relations).toEqual([
      { target: 'DT-001', cardinality: '1-N' },
      { target: 'DT-002', cardinality: '1-N' },
    ])
    expect(reservation?.sourcePreview).toEqual({
      file: 'sources/notas-reservas.md',
      focus: 14,
      lines: [
        { number: 12, text: '## Reservas' },
        { number: 13, text: 'Cada socio reserva clases desde la app.' },
        { number: 14, text: 'Una reserva guarda el socio, la clase y su estado:' },
        { number: 15, text: 'confirmada, en espera o cancelada.' },
      ],
    })
    expect(board.rejected).toEqual([
      {
        id: 'HR-004',
        type: 'HR',
        title: 'E2E de reservas',
        field: 'when',
        value: 'deploy',
        line: 4,
        message: 'deploy no es un momento válido. Usa commit, tarea o merge.',
        command: 'pnpm e2e',
      },
    ])
    expect(board.items.every((item) => Number.isFinite(Date.parse(item.modifiedAt)))).toBe(true)
  })

  it('keeps a missing context as an issue and not as a rejected item', () => {
    const board = presentBoard(path.join(fixtures, 'missing-context'))
    expect(board.items).toEqual([])
    expect(board.rejected).toEqual([])
    expect(board.issues.some((issue) => issue.code === 'missing-context')).toBe(true)
  })
})
describe('presentBoard export state', () => {
  it('flags a generated file as stale when its content differs from what Generar would write', async () => {
    const { cpSync, mkdtempSync, writeFileSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { writeExports } = await import('../src/core/write-exports')
    const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-board-')), 'project')
    cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })

    expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toMatchObject({ ok: true })
    expect(presentBoard(dir).exports.stale).toBe(false)

    // Same ids, different text inside the block: writing would change the file.
    const brief = briefFile(dir)
    const { readFileSync: read } = await import('node:fs')
    writeFileSync(brief, read(brief, 'utf8').replace('## Negocio', '## Negocio (viejo)'))
    const board = presentBoard(dir)
    expect(board.exports.stale).toBe(true)
    expect(board.exports.byDoc.brief?.stale).toBe(true)
    expect(board.exports.byDoc.agents?.stale).toBe(false)
  })
})
