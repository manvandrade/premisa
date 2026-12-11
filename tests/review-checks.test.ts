import { describe, expect, it } from 'vitest'
import { sameLineGroups } from '../src/core/review-checks'

const item = (id: string, source: string, status: 'propuesto' | 'confirmado' = 'propuesto') => ({ id, source, status })

describe('sameLineGroups', () => {
  it('groups pending items that share file and line', () => {
    const groups = sameLineGroups([
      item('AR-006', 'sources/notas-reservas.md#L44'),
      item('AR-005', 'sources/notas-reservas.md#L44'),
      item('AR-007', 'sources/notas-reservas.md#L180'),
      item('AR-001', 'sources/notas-reservas.md#L44', 'confirmado'),
      item('BR-001', 'sources/reglas.md#L44'),
    ])
    expect(groups).toEqual({ 'AR-005': ['AR-006'], 'AR-006': ['AR-005'] })
  })

  it('returns nothing when every line has one pending item', () => {
    expect(sameLineGroups([item('AR-005', 'sources/a.md#L1'), item('AR-006', 'sources/a.md#L2')])).toEqual({})
  })
})
