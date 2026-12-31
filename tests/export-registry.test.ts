import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { exportStaleness } from '../src/core/export-staleness'
import {
  configuredDestinations,
  createExportRegistry,
  enabledAdapters,
  type ExportAdapter,
  type ExportDestination,
} from '../src/core/export-registry'
import { renderSectionsBlock } from '../src/core/render-export'
import { readExportFiles, writeExports } from '../src/core/write-exports'
import { configFile } from '../src/core/paths'
import { projectFixture } from './helpers/fixtures'

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-registry-')), 'project')
  cpSync(projectFixture, dir, { recursive: true })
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
  includes: (item) => item.type === 'BR',
  renderBlock: (items, includeProposed) => renderSectionsBlock(notesSections, items, includeProposed),
}

function registryWithNotes() {
  return createExportRegistry({
    destinations: [...defaultRegistry.destinations, notesDestination],
    adapters: [...defaultRegistry.adapters, notesAdapter],
  })
}

describe('default export registry', () => {
  it('registers AGENTS.md, CLAUDE.md and Spec Kit, AGENTS.md first and Spec Kit last', () => {
    expect(defaultRegistry.destinations.map((destination) => destination.id)).toEqual(['agents', 'claude', 'grok-build', 'copilot', 'speckit'])
    expect(defaultRegistry.adapters.map((adapter) => [adapter.id, adapter.destination, adapter.path])).toEqual([
      ['agents', 'agents', 'AGENTS.md'],
      ['claude', 'claude', 'CLAUDE.md'],
      ['constitution', 'speckit', '.specify/memory/constitution.md'],
      ['brief', 'speckit', '.premisa/brief.md'],
    ])
  })

  it('reads destinations from config; without a value, only AGENTS.md stays on', () => {
    expect(configuredDestinations({}, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
    expect(configuredDestinations({ destinations: { speckit: false, claude: true } }, defaultRegistry)).toEqual({ agents: true, claude: true, 'grok-build': false, copilot: false, speckit: false })
    expect(configuredDestinations({ destinations: 'nope' }, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
    expect(defaultRegistry.destinations.find((destination) => destination.id === 'speckit')?.defaultEnabled).toBe(false)
  })

  it('lists enabled adapters in destination order', () => {
    const ids = (destinations: Record<string, boolean>) => enabledAdapters(defaultRegistry, destinations).map((adapter) => adapter.id)
    expect(ids({ agents: true, claude: true, speckit: true })).toEqual(['agents', 'claude', 'constitution', 'brief'])
    expect(ids({ agents: true, claude: false, speckit: true })).toEqual(['agents', 'constitution', 'brief'])
    expect(ids({ agents: true, claude: false, speckit: false })).toEqual(['agents', 'brief'])
    expect(ids({ agents: false, claude: false, speckit: true })).toEqual(['constitution', 'brief'])
    expect(ids({ agents: false, claude: false, speckit: false })).toEqual([])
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
    expect(registry.destinations.map((destination) => destination.id)).toEqual(['agents', 'claude', 'grok-build', 'copilot', 'notes', 'speckit'])
    expect(registry.adapters.map((adapter) => adapter.id)).toEqual(['agents', 'claude', 'notes', 'constitution', 'brief'])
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
    expect(notes).toContain('### BR-001 Fuera de plazo no hay devolución')
    expect(notes).not.toContain('AR-001')

    const files = readExportFiles(dir, registry)
    expect(files.notes).toBe(notes)
    const staleness = exportStaleness([{ id: 'BR-999', type: 'BR', status: 'confirmado' }], files, { registry })
    expect(staleness.byDoc.notes?.entering).toEqual(['BR-999'])

    const file = configFile(dir)
    writeFileSync(file, readFileSync(file, 'utf8').replace('destinations:\n', 'destinations:\n  notes: false\n'))
    expect(writeExports(dir, ['notes'], false, registry)).toMatchObject({ ok: false, code: 'destination-disabled', file: 'notes' })
  })

  it('is unknown to the default registry', () => {
    const dir = copyProject()
    expect(writeExports(dir, ['notes'], false)).toMatchObject({ ok: false, code: 'unknown-export', file: 'notes' })
    expect(existsSync(path.join(dir, 'NOTES.md'))).toBe(false)
  })
})
