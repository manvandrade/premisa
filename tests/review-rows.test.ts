import { describe, expect, it } from 'vitest'
import { groupRows, matchesQuery, proposedSources, type AttentionRow } from '../src/ui/lib/attention'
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
