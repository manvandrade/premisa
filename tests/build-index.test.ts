import { describe, expect, it } from 'vitest'
import { buildIndex, loadContext, type Item } from '../src/core/index'
import { projectFixture } from './helpers/fixtures'

describe('buildIndex', () => {
  it('counts project items and records incoming references to a data item', () => {
    const loaded = loadContext(projectFixture)
    const index = buildIndex(loaded.items.map((entry) => entry.item))

    expect(index.counts).toEqual({
      byType: { BR: 3, AR: 3, DT: 2, HR: 2 },
      byStatus: { propuesto: 3, confirmado: 7 },
    })
    expect(index.duplicates).toEqual([])
    expect(index.outgoing.get('BR-001')).toEqual(['DT-001'])
    expect(index.outgoing.get('DT-001')).toEqual(['DT-002'])
    expect(index.incoming.get('DT-001')).toEqual(['BR-001', 'DT-002'])
  })

  it('keeps the first item when the same id appears twice', () => {
    const first = businessRule('Primera copia')
    const second = businessRule('Segunda copia')
    const index = buildIndex([first, second])

    expect(index.duplicates).toEqual(['BR-003'])
    expect(index.byId.get('BR-003')?.title).toBe('Primera copia')
    expect(index.counts.byType.BR).toBe(2)
    expect(index.counts.byStatus.propuesto).toBe(2)
  })
})

function businessRule(title: string): Item {
  return {
    id: 'BR-003',
    type: 'BR',
    title,
    status: 'propuesto',
    when: 'La membresía del socio está vencida',
    then: 'Rechazar la reserva',
    source: 'sources/notas-coaches.md#L2',
  }
}
