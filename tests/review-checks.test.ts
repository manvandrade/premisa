import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadContext } from '../src/core/load-context'
import { confirmedOverlaps, sameLineGroups } from '../src/core/review-checks'

const item = (id: string, source: string, status: 'propuesto' | 'confirmado' = 'propuesto') => ({ id, source, status })

const overlapItem = (
  id: string,
  extra: {
    type?: string
    status?: 'propuesto' | 'confirmado'
    related?: string[]
    appliesTo?: string[]
    flow?: string
    supersededBy?: string
  } = {},
) => ({
  id,
  type: extra.type ?? id.slice(0, 2),
  status: extra.status ?? 'propuesto',
  related: extra.related,
  appliesTo: extra.appliesTo,
  flow: extra.flow,
  supersededBy: extra.supersededBy,
})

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

describe('confirmedOverlaps', () => {
  it('matches confirmed items linked by related in either direction', () => {
    const overlaps = confirmedOverlaps([
      overlapItem('BR-010', { related: ['BR-001'] }),
      overlapItem('BR-001', { status: 'confirmado' }),
      overlapItem('BR-011'),
      overlapItem('BR-002', { status: 'confirmado', related: ['BR-011'] }),
    ])
    expect(overlaps['BR-010']).toEqual(['BR-001'])
    expect(overlaps['BR-011']).toEqual(['BR-002'])
  })

  it('matches BR items that share applies_to or flow, related first', () => {
    const overlaps = confirmedOverlaps([
      overlapItem('BR-020', { related: ['BR-003'], appliesTo: ['POST /devoluciones'], flow: 'devolución' }),
      overlapItem('BR-003', { status: 'confirmado', appliesTo: ['GET /pedidos'], flow: 'pedido' }),
      overlapItem('BR-001', { status: 'confirmado', appliesTo: ['POST /devoluciones'], flow: 'otro' }),
      overlapItem('BR-002', { status: 'confirmado', appliesTo: ['GET /pedidos'], flow: 'devolución' }),
      overlapItem('BR-004', { appliesTo: ['POST /devoluciones'], flow: 'devolución' }),
    ])
    expect(overlaps['BR-020']).toEqual(['BR-003', 'BR-001', 'BR-002'])
  })

  it('returns BR-001 then BR-002 for proposed BR-004 in the returns-api demo', () => {
    const demoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'demo')
    const loaded = loadContext(demoRoot)
    expect(loaded.errors).toEqual([])
    const items = loaded.items.map((entry) => ({
      id: entry.item.id,
      type: entry.item.type,
      status: entry.item.status,
      related: entry.item.related,
      appliesTo: entry.item.type === 'BR' ? entry.item.applies_to : undefined,
      flow: entry.item.type === 'BR' ? entry.item.flow : undefined,
    }))
    const overlaps = confirmedOverlaps(items)
    expect(overlaps['BR-004']).toEqual(['BR-001', 'BR-002'])
    expect(overlaps['BR-004']).not.toContain('BR-003')
    expect(overlaps['BR-004']).not.toContain('BR-004')
  })

  it('loads the English returns-api demo and returns BR-001 first for BR-004', () => {
    const demoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'demo-en')
    const loaded = loadContext(demoRoot)
    expect(loaded.errors).toEqual([])
    expect(loaded.items).toHaveLength(11)
    const items = loaded.items.map((entry) => ({
      id: entry.item.id,
      type: entry.item.type,
      status: entry.item.status,
      related: entry.item.related,
      appliesTo: entry.item.type === 'BR' ? entry.item.applies_to : undefined,
      flow: entry.item.type === 'BR' ? entry.item.flow : undefined,
    }))
    const overlaps = confirmedOverlaps(items)
    expect(overlaps['BR-004']?.[0]).toBe('BR-001')
    expect(overlaps['BR-004']).toEqual(['BR-001', 'BR-002'])
  })

  it('returns an empty list when a proposed item has no confirmed overlap', () => {
    const overlaps = confirmedOverlaps([
      overlapItem('HR-002', { related: ['HR-009'] }),
      overlapItem('HR-001', { status: 'confirmado' }),
      overlapItem('BR-010', { appliesTo: ['POST /pagos'], flow: 'pago' }),
      overlapItem('BR-001', { status: 'confirmado', appliesTo: ['POST /devoluciones'], flow: 'devolución' }),
    ])
    expect(overlaps['HR-002'] ?? []).toEqual([])
    expect(overlaps['BR-010'] ?? []).toEqual([])
  })

  it('ignores related items of another type and other proposed items', () => {
    const overlaps = confirmedOverlaps([
      overlapItem('BR-004', { related: ['DT-001', 'BR-003'] }),
      overlapItem('DT-001', { status: 'confirmado' }),
      overlapItem('BR-003'),
      overlapItem('BR-001', { status: 'confirmado' }),
    ])
    expect(overlaps['BR-004'] ?? []).toEqual([])
  })

  it('ignores confirmed items that already have superseded_by', () => {
    const overlaps = confirmedOverlaps([
      overlapItem('BR-004', { related: ['BR-001'], appliesTo: ['POST /devoluciones'], flow: 'devolución' }),
      overlapItem('BR-001', { status: 'confirmado', appliesTo: ['POST /devoluciones'], flow: 'devolución', supersededBy: 'BR-004' }),
      overlapItem('BR-002', { status: 'confirmado', appliesTo: ['POST /devoluciones'], flow: 'devolución' }),
    ])
    expect(overlaps['BR-004']).toEqual(['BR-002'])
  })
})
