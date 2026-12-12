import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { exportStaleness } from '../src/core/export-staleness'
import {
  adaptersForType,
  configuredDestinations,
  createExportRegistry,
  enabledAdapters,
  type ExportAdapter,
  type ExportDestination,
} from '../src/core/export-registry'
import { renderSectionsBlock } from '../src/core/render-export'
import { readExportFiles, writeExports } from '../src/core/write-exports'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-registry-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

/** A destination and adapter defined entirely outside src/core: the core is not edited to add them. */
const notesDestination: ExportDestination = { id: 'notes', label: 'Notas', detail: 'NOTES.md en la raíz del repo' }
const notesSections = [{ title: 'Negocio', type: 'BR' as const }]
const notesAdapter: ExportAdapter = {
  id: 'notes',
  destination: 'notes',
  path: 'NOTES.md',
  fileTitle: 'Notas',
  title: 'NOTES.md',
  detail: 'Negocio',
  tab: 'NOTES.md',
  types: ['BR'],
  renderBlock: (items, includeProposed) => renderSectionsBlock(notesSections, items, includeProposed),
}

function registryWithNotes() {
  return createExportRegistry({
    destinations: [...defaultRegistry.destinations, notesDestination],
    adapters: [...defaultRegistry.adapters, notesAdapter],
  })
}

describe('default export registry', () => {
  it('registers AGENTS.md and Spec Kit, AGENTS.md first and Spec Kit last', () => {
    expect(defaultRegistry.destinations.map((destination) => destination.id)).toEqual(['agents', 'speckit'])
    expect(defaultRegistry.adapters.map((adapter) => [adapter.id, adapter.destination, adapter.path])).toEqual([
      ['agents', 'agents', 'AGENTS.md'],
      ['constitution', 'speckit', '.specify/memory/constitution.md'],
      ['brief', 'speckit', '.context/brief.md'],
    ])
  })

  it('reads destinations from config, on unless set to false', () => {
    expect(configuredDestinations({}, defaultRegistry)).toEqual({ agents: true, speckit: true })
    expect(configuredDestinations({ destinations: { speckit: false } }, defaultRegistry)).toEqual({ agents: true, speckit: false })
    expect(configuredDestinations({ destinations: 'nope' }, defaultRegistry)).toEqual({ agents: true, speckit: true })
  })

  it('lists enabled adapters in destination order', () => {
    const ids = (destinations: Record<string, boolean>) => enabledAdapters(defaultRegistry, destinations).map((adapter) => adapter.id)
    expect(ids({ agents: true, speckit: true })).toEqual(['agents', 'constitution', 'brief'])
    expect(ids({ agents: true, speckit: false })).toEqual(['agents'])
    expect(ids({ agents: false, speckit: true })).toEqual(['constitution', 'brief'])
    expect(ids({ agents: false, speckit: false })).toEqual([])
  })

  it('knows which enabled files each item type goes to', () => {
    const paths = (type: 'BR' | 'AR' | 'DT' | 'HR', destinations = { agents: true, speckit: true }) =>
      adaptersForType(defaultRegistry, destinations, type).map((adapter) => adapter.path)
    expect(paths('AR')).toEqual(['AGENTS.md', '.specify/memory/constitution.md'])
    expect(paths('HR')).toEqual(['AGENTS.md', '.specify/memory/constitution.md'])
    expect(paths('BR')).toEqual(['.context/brief.md'])
    expect(paths('DT', { agents: true, speckit: false })).toEqual([])
  })
})

describe('createExportRegistry', () => {
  it('rejects duplicate adapter ids and adapters of unknown destinations', () => {
    expect(() =>
      createExportRegistry({ destinations: defaultRegistry.destinations, adapters: [...defaultRegistry.adapters, defaultRegistry.adapters[0]!] }),
    ).toThrow(/duplicate/i)
    expect(() => createExportRegistry({ destinations: defaultRegistry.destinations, adapters: [notesAdapter] })).toThrow(/unknown destination/i)
  })

  it('places a new destination between AGENTS.md and Spec Kit', () => {
    const registry = registryWithNotes()
    expect(registry.destinations.map((destination) => destination.id)).toEqual(['agents', 'notes', 'speckit'])
    expect(registry.adapters.map((adapter) => adapter.id)).toEqual(['agents', 'notes', 'constitution', 'brief'])
  })
})

describe('a test adapter, without touching the core', () => {
  it('is written, read back, tracked for staleness and respects its destination switch', () => {
    const dir = copyProject()
    const registry = registryWithNotes()

    const written = writeExports(dir, ['notes'], false, registry)
    expect(written).toEqual({ ok: true, written: ['notes'] })
    const notes = readFileSync(path.join(dir, 'NOTES.md'), 'utf8')
    expect(notes.startsWith('# Notas\n\n<!-- premisa:start -->')).toBe(true)
    expect(notes).toContain('### BR-001 Choque de horario')
    expect(notes).not.toContain('AR-001')

    const files = readExportFiles(dir, registry)
    expect(files.notes).toBe(notes)
    const staleness = exportStaleness([{ id: 'BR-999', type: 'BR', status: 'confirmado' }], files, { registry })
    expect(staleness.byDoc.notes?.entering).toEqual(['BR-999'])

    const configFile = path.join(dir, '.context', 'config.yml')
    writeFileSync(configFile, readFileSync(configFile, 'utf8').replace('destinations:\n', 'destinations:\n  notes: false\n'))
    expect(writeExports(dir, ['notes'], false, registry)).toMatchObject({ ok: false, code: 'destination-disabled', file: 'notes' })
  })

  it('is unknown to the default registry', () => {
    const dir = copyProject()
    expect(writeExports(dir, ['notes'], false)).toMatchObject({ ok: false, code: 'unknown-export', file: 'notes' })
    expect(existsSync(path.join(dir, 'NOTES.md'))).toBe(false)
  })
})
