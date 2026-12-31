import { describe, expect, it } from 'vitest'
import { createExportRegistry } from '../src/core/export-registry'
import { citedIds, exportFileState, exportStaleness } from '../src/core/export-staleness'

const brief = `# Brief

Texto propio con BR-009 fuera del bloque.

<!-- premisa:start -->

## Negocio

### BR-001 Choque de horario
- Aplica a: DT-001

### BR-003 Membresía vencida

## Estructuras

### DT-001 Socio

<!-- premisa:end -->
`

const items = [
  { id: 'BR-001', type: 'BR' as const, status: 'confirmado' as const },
  { id: 'BR-002', type: 'BR' as const, status: 'confirmado' as const },
  { id: 'BR-003', type: 'BR' as const, status: 'propuesto' as const },
  { id: 'DT-001', type: 'DT' as const, status: 'confirmado' as const },
  { id: 'AR-001', type: 'AR' as const, status: 'confirmado' as const },
]

describe('citedIds', () => {
  it('reads only item headings inside the premisa block', () => {
    expect(citedIds(brief)).toEqual(['BR-001', 'BR-003', 'DT-001'])
    expect(citedIds('# Sin bloque\n\n### BR-001 Algo\n')).toEqual([])
  })
})

describe('exportStaleness', () => {
  it('compares confirmed ids per destination with the ids cited in each file', () => {
    const result = exportStaleness(items, { brief, constitution: null, agents: '<!-- premisa:start -->\n\n### AR-001 Capas\n\n<!-- premisa:end -->\n' })

    expect(result.byDoc.brief).toEqual({
      generated: true,
      cited: ['BR-001', 'BR-003', 'DT-001'],
      stale: true,
      // Without severity every BR, AR and DT reads as should, so the brief also expects AR-001.
      entering: ['AR-001', 'BR-002'],
      leaving: [{ id: 'BR-003', reason: 'proposed' }],
      edited: false,
    })
    expect(result.byDoc.agents).toEqual({
      generated: true,
      stale: true,
      cited: ['AR-001'],
      entering: [],
      leaving: [{ id: 'AR-001', reason: 'moved' }],
      edited: false,
    })
    expect(result.byDoc.constitution).toEqual({ generated: false, stale: false, cited: [], entering: [], leaving: [], edited: false })
    expect(result.stale).toBe(true)
  })

  it('follows severity: a must item belongs to the constitution, not the brief', () => {
    const moved = items.map((item) => (item.id === 'BR-001' ? { ...item, severity: 'must' as const } : item))
    const constitution = '<!-- premisa:start -->\n\n### AR-001 Capas\n\n<!-- premisa:end -->\n'
    const result = exportStaleness(moved, { brief, constitution, agents: null }, { context: { speckit: true } })

    expect(result.byDoc.brief.leaving).toEqual([
      { id: 'BR-001', reason: 'moved' },
      { id: 'BR-003', reason: 'proposed' },
    ])
    expect(result.byDoc.constitution.entering).toEqual(['BR-001'])
    expect(result.byDoc.constitution.leaving).toEqual([{ id: 'AR-001', reason: 'moved' }])
  })

  it('marks ids that no longer exist as removed', () => {
    const result = exportStaleness(items.slice(0, 1), { brief, constitution: null, agents: null })
    expect(result.byDoc.brief.leaving).toEqual([
      { id: 'BR-003', reason: 'removed' },
      { id: 'DT-001', reason: 'removed' },
    ])
  })
})

describe('exportStaleness with enabled documents', () => {
  it('ignores documents outside the enabled list', () => {
    const files = { agents: null, constitution: null, brief }
    expect(exportStaleness(items, files).stale).toBe(true)
    expect(exportStaleness(items, files, { enabled: ['agents', 'constitution'] }).stale).toBe(false)
  })
})

describe('exportFileState', () => {
  it('reads a missing file as new, a file that would change as stale and an identical one as current', () => {
    expect(exportFileState(null, 'x\n')).toBe('new')
    expect(exportFileState('', 'x\n')).toBe('new')
    expect(exportFileState('viejo\n', 'x\n')).toBe('stale')
    expect(exportFileState('x\n', 'x\n')).toBe('current')
  })
})

describe('exportStaleness with the next content of each file', () => {
  it('marks a file stale when writing would change it, even if it cites the same ids', () => {
    const agents = '<!-- premisa:start -->\n\n### AR-001 Capas\n\n<!-- premisa:end -->\n'
    const onlyAr = [{ id: 'AR-001', type: 'AR' as const, status: 'confirmado' as const, severity: 'must' as const }]
    const registry = createExportRegistry({
      destinations: [{ id: 'agents', label: 'AGENTS.md', detail: '' }],
      adapters: [{ id: 'agents', destination: 'agents', path: 'AGENTS.md', title: '', detail: '', tab: '', includes: (item) => item.type === 'AR', renderBlock: () => '' }],
    })

    const sameIds = exportStaleness(onlyAr, { agents }, { registry })
    expect(sameIds.byDoc.agents.stale).toBe(false)

    const changed = exportStaleness(onlyAr, { agents }, { registry, next: { agents: `# Título\n\n${agents}` } })
    expect(changed.byDoc.agents).toMatchObject({ stale: true, entering: [], leaving: [] })
    expect(changed.stale).toBe(true)

    const same = exportStaleness(onlyAr, { agents }, { registry, next: { agents } })
    expect(same.stale).toBe(false)
  })
})
