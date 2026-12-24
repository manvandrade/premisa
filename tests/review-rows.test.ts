import { describe, expect, it } from 'vitest'
import { groupRows, matchesQuery, proposedSources, scopeText, severityNotice, type AttentionRow } from '../src/ui/lib/attention'
import type { BoardItem, ItemType } from '../src/ui/lib/types'

function row(id: string, title: string, source: string, tone: 'propuesto' | 'error' = 'propuesto'): AttentionRow {
  const item: BoardItem = {
    id,
    type: id.slice(0, 2) as ItemType,
    title,
    status: 'propuesto',
    source,
    modifiedAt: '2026-12-01T00:00:00.000Z',
    traced: true,
  }
  return { id, title, tone, kind: '', meta: '', line: 1, message: '', item }
}

const rows = [
  row('AR-005', 'Solo es consumido por la API', 'sources/notas-reservas.md#L44'),
  row('AR-006', 'Solo habla con MongoDB', 'sources/notas-reservas.md#L44'),
  row('HR-001', 'Type checking estricto', 'sources/notas-reservas.md#L180'),
  row('BR-001', 'Cupo máximo por clase', 'sources/reglas.md#L3'),
  row('DT-001', 'Reserva', 'sources/notas-reservas.md#L50', 'error'),
]

describe('review rows', () => {
  it('filters by id or title, ignoring case', () => {
    expect(rows.filter((r) => matchesQuery(r, 'mongo')).map((r) => r.id)).toEqual(['AR-006'])
    expect(rows.filter((r) => matchesQuery(r, 'hr-001')).map((r) => r.id)).toEqual(['HR-001'])
    expect(rows.filter((r) => matchesQuery(r, '  ')).length).toBe(rows.length)
  })

  it('groups rows by type in review order', () => {
    expect(groupRows(rows).map((group) => [group.type, group.rows.length])).toEqual([
      ['AR', 2],
      ['HR', 1],
      ['BR', 1],
      ['DT', 1],
    ])
  })

  it('lists the distinct source files of proposed items', () => {
    expect(proposedSources(rows)).toEqual(['notas-reservas.md', 'reglas.md'])
  })
})

describe('severity in review', () => {
  const item = row('BR-009', 'Máximo dos reservas', 'sources/reglas.md#L3').item!

  it('warns when the item does not declare severity', () => {
    expect(severityNotice({ ...item, severity: 'should', severityMissing: true })).toBe(
      'No severity: treated as Recommended. Add severity: must (Required) or should (Recommended) in the file.',
    )
  })

  it('says nothing when severity is declared', () => {
    expect(severityNotice({ ...item, severity: 'must' })).toBeNull()
    expect(severityNotice({ ...item, severity: 'should' })).toBeNull()
  })

  it('reads the scope as Global or the list of globs', () => {
    expect(scopeText(undefined)).toBeUndefined()
    expect(scopeText('global')).toBe('Global')
    expect(scopeText(['src/pagos/**', 'src/reservas/**'])).toBe('src/pagos/**, src/reservas/**')
  })
})
