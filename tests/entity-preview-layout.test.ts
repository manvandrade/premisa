import { describe, expect, it } from 'vitest'
import {
  PREVIEW_NODE_HEIGHT,
  PREVIEW_NODE_WIDTH,
  layoutEntityPreview,
  pickPreviewLayout,
  previewRelations,
  previewZoom,
} from '../src/ui/lib/entity-preview-layout'
import type { BoardItem } from '../src/ui/lib/types'

function entity(id: string, title: string, relations: { target: string; cardinality: string }[] = []): BoardItem {
  return { id, title, type: 'DT', status: 'propuesto', source: 'sources/notas.md#L1', modifiedAt: '2026-12-01T00:00:00.000Z', traced: true, fields: [], relations } as BoardItem
}

const gym = [
  entity('DT-001', 'Socio', [{ target: 'DT-003', cardinality: '1-N' }]),
  entity('DT-002', 'Clase', [{ target: 'DT-003', cardinality: '1-N' }]),
  entity('DT-003', 'Reserva'),
]

describe('previewRelations', () => {
  it('reads each relation as source cardinality target', () => {
    expect(previewRelations(gym)).toEqual([
      { id: 'DT-001-DT-003', source: 'DT-001', target: 'DT-003', sourceLabel: '1', targetLabel: 'N' },
      { id: 'DT-002-DT-003', source: 'DT-002', target: 'DT-003', sourceLabel: '1', targetLabel: 'N' },
    ])
  })

  it('skips missing targets, self references and the reverse of a pair already drawn', () => {
    const items = [
      entity('DT-001', 'Socio', [
        { target: 'DT-009', cardinality: '1-N' },
        { target: 'DT-001', cardinality: '1-1' },
        { target: 'DT-002', cardinality: 'N-N' },
      ]),
      entity('DT-002', 'Clase', [{ target: 'DT-001', cardinality: 'N-N' }]),
    ]
    expect(previewRelations(items).map((relation) => relation.id)).toEqual(['DT-001-DT-002'])
  })
})

describe('layoutEntityPreview', () => {
  it('puts the one side before the many side, left to right or top to bottom', () => {
    const wide = layoutEntityPreview(gym, 'LR')
    const tall = layoutEntityPreview(gym, 'TB')
    const at = (layout: typeof wide, id: string) => layout.nodes.find((node) => node.item.id === id)!
    expect(at(wide, 'DT-003').x).toBeGreaterThan(at(wide, 'DT-001').x + PREVIEW_NODE_WIDTH)
    expect(at(tall, 'DT-003').y).toBeGreaterThan(at(tall, 'DT-001').y + PREVIEW_NODE_HEIGHT)
  })

  it('gives every connection its own port and labels each end with its cardinality', () => {
    const layout = layoutEntityPreview(gym, 'LR')
    const reserva = layout.nodes.find((node) => node.item.id === 'DT-003')!
    expect(reserva.ports).toHaveLength(2)
    expect(new Set(reserva.ports.map((port) => port.offset)).size).toBe(2)
    for (const edge of layout.edges) {
      expect(edge.from.label).toBe('1')
      expect(edge.to.label).toBe('N')
    }
    const labels = layout.edges.map((edge) => `${edge.to.labelX},${edge.to.labelY}`)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('keeps every node inside the reported size', () => {
    for (const direction of ['LR', 'TB'] as const) {
      const layout = layoutEntityPreview(gym, direction)
      for (const node of layout.nodes) {
        expect(node.x).toBeGreaterThanOrEqual(0)
        expect(node.y).toBeGreaterThanOrEqual(0)
        expect(node.x + PREVIEW_NODE_WIDTH).toBeLessThanOrEqual(layout.width)
        expect(node.y + PREVIEW_NODE_HEIGHT).toBeLessThanOrEqual(layout.height)
      }
    }
  })
})

describe('pickPreviewLayout', () => {
  const chain = [
    entity('DT-001', 'Socio', [{ target: 'DT-002', cardinality: '1-N' }]),
    entity('DT-002', 'Reserva', [{ target: 'DT-003', cardinality: '1-1' }]),
    entity('DT-003', 'Pago'),
  ]
  const wide = layoutEntityPreview(chain, 'LR')
  const tall = layoutEntityPreview(chain, 'TB')

  it('stays left to right when it fits', () => {
    expect(pickPreviewLayout(wide, tall, wide.width + 10).direction).toBe('LR')
  })

  it('turns top to bottom on a narrow card where that keeps the entities larger', () => {
    const narrow = 320
    const picked = pickPreviewLayout(wide, tall, narrow)
    expect(picked.direction).toBe('TB')
    expect(previewZoom(picked, narrow)).toBeGreaterThan(previewZoom(wide, narrow))
  })
})
