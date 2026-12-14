import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { blockHash, readLock } from '../src/core/export-lock'
import { findAdapter } from '../src/core/export-registry'
import { citedIds } from '../src/core/export-staleness'
import { type Item } from '../src/core/item'
import { extractPremisaBlock } from '../src/core/premisa-block'
import { presentBoard } from '../src/core/present-board'
import { headerIds, itemToExport, renderExportBlock, type ExportItem } from '../src/core/render-export'
import { writeExports } from '../src/core/write-exports'
import { lockFile, lockPath, PROJECT_DIR } from '../src/core/paths'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const source = 'sources/notas-reservas.md#L2'

const raw: Item[] = [
  { id: 'HR-201', type: 'HR', title: 'Lint sin errores', status: 'confirmado', command: 'pnpm lint', when: 'commit', source },
  { id: 'BR-201', type: 'BR', title: 'Clase llena', status: 'confirmado', severity: 'must', when: 'No hay cupo', then: 'Ofrecer lista de espera', source },
  { id: 'BR-202', type: 'BR', title: 'Cancelación', status: 'confirmado', when: 'Cancela tarde', then: 'Pierde la clase', source },
  { id: 'BR-203', type: 'BR', title: 'Propuesta', status: 'propuesto', when: 'x', then: 'y', source },
  {
    id: 'DT-201', type: 'DT', title: 'Socio', status: 'confirmado', severity: 'must', source,
    definition: 'Persona con membresía activa', fields: [{ name: 'id', type: 'string' }],
  },
  {
    id: 'AR-201', type: 'AR', title: 'Módulos', status: 'confirmado', severity: 'must', kind: 'patron', source,
    decision: 'Un módulo por dominio',
  },
]
const items: ExportItem[] = raw.map((item) => itemToExport(item))

function block(id: string, includeProposed = false): string {
  return renderExportBlock(findAdapter(defaultRegistry, id)!, items, includeProposed, {})
}

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-trace-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

describe('header with the included ids, inside the markers', () => {
  it('goes right after the start marker in every generated file', () => {
    for (const adapter of defaultRegistry.adapters) {
      const lines = block(adapter.id).split('\n')
      expect(lines[0]).toBe('<!-- premisa:start -->')
      expect(lines[1]).toMatch(/^<!-- ítems: .+ -->$/)
      expect(lines[2]).toBe('')
    }
  })

  it('lists the ids each file includes, sorted', () => {
    expect(block('agents').split('\n')[1]).toBe('<!-- ítems: HR-201 -->')
    expect(block('constitution').split('\n')[1]).toBe('<!-- ítems: AR-201, BR-201, DT-201 -->')
    // The brief also cites the constitution ids, the glossary and the decisions.
    expect(block('brief').split('\n')[1]).toBe('<!-- ítems: AR-201, BR-201, BR-202, DT-201 -->')
    expect(block('brief', true).split('\n')[1]).toBe('<!-- ítems: AR-201, BR-201, BR-202, BR-203, DT-201 -->')
  })

  it('says ninguno when the file includes no item', () => {
    expect(renderExportBlock(findAdapter(defaultRegistry, 'agents')!, [], false, {}).split('\n')[1]).toBe('<!-- ítems: ninguno -->')
  })

  it('reads the ids back from the header', () => {
    expect(headerIds(block('brief'))).toEqual(['AR-201', 'BR-201', 'BR-202', 'DT-201'])
    expect(headerIds('# Sin bloque\n')).toEqual([])
    expect(headerIds(renderExportBlock(findAdapter(defaultRegistry, 'agents')!, [], false, {}))).toEqual([])
  })

  it('does not change which items each file cites as its own', () => {
    expect(citedIds(block('brief'))).toEqual(['BR-202'])
    expect(citedIds(block('constitution'))).toEqual(['BR-201', 'AR-201', 'DT-201'])
  })
})

describe('extractPremisaBlock', () => {
  it('returns the block from start to end marker, or null', () => {
    const content = 'Arriba\n\n<!-- premisa:start -->\nhola\n<!-- premisa:end -->\nAbajo\n'
    expect(extractPremisaBlock(content)).toBe('<!-- premisa:start -->\nhola\n<!-- premisa:end -->\n')
    expect(extractPremisaBlock(content.replace(/\n/g, '\r\n'))).toBe('<!-- premisa:start -->\nhola\n<!-- premisa:end -->\n')
    expect(extractPremisaBlock('sin marcas\n')).toBeNull()
    expect(extractPremisaBlock('<!-- premisa:end -->\n<!-- premisa:start -->\n')).toBeNull()
  })
})

describe('.premisa/premisa.lock', () => {
  it('stores the block hash and ids of every written file', () => {
    const dir = copyProject()
    expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toMatchObject({ ok: true })

    const stored = lockFile(dir)
    expect(lockPath()).toBe(`${PROJECT_DIR}/premisa.lock`)
    const lock = readLock(dir)
    expect(Object.keys(lock.files)).toEqual(['AGENTS.md', '.specify/memory/constitution.md', '.premisa/brief.md'])
    for (const adapter of defaultRegistry.adapters.filter((entry) => entry.id !== 'claude')) {
      const content = readFileSync(path.join(dir, adapter.path), 'utf8')
      const blockText = extractPremisaBlock(content)!
      expect(lock.files[adapter.path]).toEqual({
        sha256: createHash('sha256').update(blockText).digest('hex'),
        ids: headerIds(content),
      })
      expect(blockHash(content)).toBe(lock.files[adapter.path]!.sha256)
    }
    expect(readFileSync(stored, 'utf8').startsWith('{\n  "version": 1,')).toBe(true)
  })

  it('does not rewrite the lock when nothing changes, and keeps entries of other files', () => {
    const dir = copyProject()
    writeExports(dir, ['agents'], false)
    const first = readFileSync(lockFile(dir), 'utf8')
    expect(writeExports(dir, ['agents'], false)).toEqual({ ok: true, written: [] })
    expect(readFileSync(lockFile(dir), 'utf8')).toBe(first)

    writeExports(dir, ['brief'], false)
    expect(Object.keys(readLock(dir).files)).toEqual(['AGENTS.md', '.premisa/brief.md'])
  })

  it('hashes the block only, so text outside the markers does not matter', () => {
    const dir = copyProject()
    writeExports(dir, ['agents'], false)
    const file = path.join(dir, 'AGENTS.md')
    writeFileSync(file, `Notas del equipo\n\n${readFileSync(file, 'utf8')}Más notas\n`)
    expect(blockHash(readFileSync(file, 'utf8'))).toBe(readLock(dir).files['AGENTS.md']!.sha256)
  })

  it('reads a missing or broken lock as empty', () => {
    const dir = copyProject()
    expect(existsSync(lockFile(dir))).toBe(false)
    expect(readLock(dir)).toEqual({ version: 1, files: {} })
    writeFileSync(lockFile(dir), 'no es json')
    expect(readLock(dir)).toEqual({ version: 1, files: {} })
  })
})

describe('blocks edited by hand', () => {
  it('flags a block whose hash no longer matches the lock, until it is written again', () => {
    const dir = copyProject()
    writeExports(dir, ['agents', 'brief'], false)
    expect(presentBoard(dir).exports.byDoc.agents?.edited).toBe(false)

    const file = path.join(dir, 'AGENTS.md')
    writeFileSync(file, readFileSync(file, 'utf8').replace('## Calidad', '## Calidad (a mano)'))
    const board = presentBoard(dir)
    expect(board.exports.byDoc.agents?.edited).toBe(true)
    expect(board.exports.byDoc.brief?.edited).toBe(false)

    writeExports(dir, ['agents'], false)
    expect(presentBoard(dir).exports.byDoc.agents?.edited).toBe(false)
  })

  it('does not flag files that have no lock entry', () => {
    const dir = copyProject()
    writeFileSync(path.join(dir, 'AGENTS.md'), '<!-- premisa:start -->\nviejo\n<!-- premisa:end -->\n')
    expect(presentBoard(dir).exports.byDoc.agents?.edited).toBe(false)
  })
})
