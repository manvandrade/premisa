import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { presentBoard } from '../src/core/present-board'
import { briefFile } from '../src/core/paths'
import { addInvalidWhen, copyProject, fixture, projectFixture } from './helpers/fixtures'

describe('presentBoard', () => {
  it('names returns-api and keeps the preview fields', () => {
    const board = presentBoard(projectFixture)
    const business = board.items.find((item) => item.id === 'BR-001')
    const architecture = board.items.find((item) => item.id === 'AR-003')
    const order = board.items.find((item) => item.id === 'DT-001')

    expect(board.reviewer.name === null || board.reviewer.name.length > 0).toBe(true)
    expect(board.reviewer.email === null || board.reviewer.email.length > 0).toBe(true)
    expect(board.project).toBe('returns-api')
    expect(board.layers).toEqual(['Tienda', 'API'])
    expect(board.destinations).toEqual({ agents: true, claude: true, 'grok-build': false, copilot: false, speckit: true })
    expect(board.idPrefixes).toEqual({ BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' })
    expect(board.summary).toEqual({
      byType: { BR: 3, AR: 3, DT: 2, HR: 2 },
      byStatus: { propuesto: 3, confirmado: 7 },
    })
    expect(business).toMatchObject({
      status: 'confirmado',
      traced: true,
      when: 'Pasaron más de 30 días desde la entrega',
      then: 'Rechazar la devolución',
    })
    expect(board.items.find((item) => item.id === 'AR-001')?.layer).toBe('API')
    expect(board.items.find((item) => item.id === 'AR-002')?.layer).toBe('Tienda')
    expect(architecture?.stance).toBe('evitar')
    expect(board.items.find((item) => item.id === 'HR-002')?.when).toBe('merge')
    expect(order?.fields?.map((field) => field.name)).toEqual(['id', 'entregado_en', 'estado'])
    expect(order?.relations).toEqual([{ target: 'DT-002', cardinality: '1-N' }])
    expect(order?.sourcePreview).toEqual({
      file: 'sources/notas-devoluciones.md',
      focus: 21,
      lines: [
        { number: 19, text: '## Datos' },
        { number: 20, text: '' },
        { number: 21, text: 'Un pedido identifica la compra, guarda la fecha de entrega y el estado.' },
        { number: 22, text: 'Un pedido puede originar varias devoluciones.' },
      ],
    })
    expect(board.rejected).toEqual([])
    expect(board.items.every((item) => Number.isFinite(Date.parse(item.modifiedAt)))).toBe(true)
  })

  it('leaves only AGENTS.md on when config.yml has no destinations', () => {
    const dir = copyProject()
    const configPath = path.join(dir, '.premisa', 'config.yml')
    writeFileSync(configPath, readFileSync(configPath, 'utf8').replace(/destinations:\n(?:  .+\n)*/, ''))
    expect(presentBoard(dir).destinations).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
  })

  it('rejects an HR whose when is not a known moment', () => {
    const dir = copyProject()
    addInvalidWhen(dir)
    expect(presentBoard(dir).rejected).toEqual([
      {
        id: 'HR-004',
        type: 'HR',
        title: 'E2E de devoluciones',
        field: 'when',
        value: 'deploy',
        line: 4,
        message: 'deploy no es un momento válido. Usa commit, tarea o merge.',
        command: 'npm run e2e',
      },
    ])
  })

  it('presents rejected when messages in English when the project language is en', () => {
    const dir = copyProject()
    addInvalidWhen(dir)
    const configPath = path.join(dir, '.premisa', 'config.yml')
    writeFileSync(configPath, readFileSync(configPath, 'utf8').replace('language: es', 'language: en'))
    expect(presentBoard(dir).rejected[0]?.message).toBe('deploy is not a valid moment. Use commit, task (tarea) or merge.')
  })

  it('keeps a missing context as an issue and not as a rejected item', () => {
    const board = presentBoard(fixture('missing-context'))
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
    cpSync(projectFixture, dir, { recursive: true })

    expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toMatchObject({ ok: true })
    expect(presentBoard(dir).exports.stale).toBe(false)

    // Same ids, different text inside the block: writing would change the file.
    const brief = briefFile(dir)
    const { readFileSync: read } = await import('node:fs')
    writeFileSync(brief, read(brief, 'utf8').replace('## Arquitectura', '## Arquitectura (viejo)'))
    const board = presentBoard(dir)
    expect(board.exports.stale).toBe(true)
    expect(board.exports.byDoc.brief?.stale).toBe(true)
    expect(board.exports.byDoc.agents?.stale).toBe(false)
  })
})
