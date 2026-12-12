import { describe, expect, it } from 'vitest'
import { citedIds, exportStaleness } from '../src/core/export-staleness'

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
      entering: ['BR-002'],
      leaving: [{ id: 'BR-003', reason: 'proposed' }],
    })
    expect(result.byDoc.agents).toEqual({ generated: true, stale: false, cited: ['AR-001'], entering: [], leaving: [] })
    expect(result.byDoc.constitution).toEqual({ generated: false, stale: false, cited: [], entering: [], leaving: [] })
    expect(result.stale).toBe(true)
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
