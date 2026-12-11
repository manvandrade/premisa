import { describe, expect, it } from 'vitest'
import { layoutEntities } from '../src/ui/lib/entity-layout'
import { diagramViolations, randomDiagrams } from './support/diagram-rules'
import type { BoardItem } from '../src/ui/lib/types'

function entity(id: string, title: string, relations: { target: string; cardinality: string }[] = [], fields = 2): BoardItem {
  return {
    id,
    title,
    type: 'DT',
    status: 'propuesto',
    source: 'sources/notas.md#L1',
    fields: Array.from({ length: fields }, (_, index) => ({ name: `f${index}`, type: 'string' })),
    relations,
  } as BoardItem
}

const library = [
  entity('DT-001', 'autores', [{ target: 'DT-002', cardinality: '1-N' }]),
  entity('DT-002', 'libros', [{ target: 'DT-004', cardinality: '1-N' }], 9),
  entity('DT-003', 'socios', [{ target: 'DT-004', cardinality: '1-N' }]),
  entity('DT-004', 'prestamos', [], 7),
]

const wide = [
  entity('DT-001', 'a', [{ target: 'DT-012', cardinality: '1-N' }, { target: 'DT-020', cardinality: '1-N' }]),
  entity('DT-002', 'b', [{ target: 'DT-011', cardinality: '1-N' }, { target: 'DT-021', cardinality: '1-N' }]),
  entity('DT-003', 'c', [{ target: 'DT-021', cardinality: 'N-N' }]),
  entity('DT-011', 'd', [{ target: 'DT-020', cardinality: '1-N' }], 6),
  entity('DT-012', 'e', [{ target: 'DT-021', cardinality: '1-1' }], 4),
  entity('DT-020', 'f', [], 3),
  entity('DT-021', 'g', [], 5),
]

describe('layoutEntities', () => {
  it('draws one edge per relation with its cardinality', () => {
    const layout = layoutEntities(library)
    expect(layout.edges.map(({ id, source, target, label }) => ({ id, source, target, label }))).toEqual([
      { id: 'DT-001-DT-002-0', source: 'DT-001', target: 'DT-002', label: '1:N' },
      { id: 'DT-002-DT-004-0', source: 'DT-002', target: 'DT-004', label: '1:N' },
      { id: 'DT-003-DT-004-0', source: 'DT-003', target: 'DT-004', label: '1:N' },
    ])
  })

  it('places each entity in a column after the entities that point at it', () => {
    const layout = layoutEntities(library)
    const column = Object.fromEntries(layout.nodes.map((node) => [node.item.id, node.column]))
    expect(column).toEqual({ 'DT-001': 0, 'DT-003': 0, 'DT-002': 1, 'DT-004': 2 })
    const x = Object.fromEntries(layout.nodes.map((node) => [node.item.id, node.x]))
    expect(x['DT-001']).toBe(x['DT-003'])
    expect(x['DT-002']).toBeGreaterThan(x['DT-001'] ?? 0)
    expect(x['DT-004']).toBeGreaterThan(x['DT-002'] ?? 0)
  })

  it('stacks entities of the same column without overlap', () => {
    const layout = layoutEntities(library)
    const autores = layout.nodes.find((node) => node.item.id === 'DT-001')
    const socios = layout.nodes.find((node) => node.item.id === 'DT-003')
    expect(socios?.y).toBeGreaterThanOrEqual((autores?.y ?? 0) + (autores?.height ?? 0))
    expect(layout.height).toBeGreaterThanOrEqual((socios?.y ?? 0) + (socios?.height ?? 0))
  })

  it('keeps every drawing rule on the library and a wider diagram', () => {
    expect(diagramViolations(layoutEntities(library))).toEqual([])
    expect(diagramViolations(layoutEntities(wide))).toEqual([])
  })

  it('draws a direct edge straight when both ends allow it', () => {
    const edge = layoutEntities(library).edges.find((item) => item.id === 'DT-002-DT-004-0')
    expect(edge?.points).toHaveLength(2)
  })

  it('puts each label next to where its edge leaves the entity', () => {
    const layout = layoutEntities(library)
    for (const edge of layout.edges) {
      expect(edge.labelY).toBe(edge.points[0]?.y)
      expect(edge.labelX).toBeGreaterThan(edge.points[0]?.x ?? 0)
    }
  })

  it('gives each edge its own port on a shared entity', () => {
    const layout = layoutEntities(library)
    const into = layout.edges.filter((edge) => edge.target === 'DT-004').map((edge) => edge.points.at(-1)?.y)
    expect(new Set(into).size).toBe(into.length)
  })

  it('reorders a column to remove a crossing', () => {
    const layout = layoutEntities([
      entity('DT-001', 'a', [{ target: 'DT-004', cardinality: '1-N' }]),
      entity('DT-002', 'b', [{ target: 'DT-003', cardinality: '1-N' }]),
      entity('DT-003', 'c'),
      entity('DT-004', 'd'),
    ])
    const y = (id: string) => layout.nodes.find((node) => node.item.id === id)?.y ?? 0
    expect(y('DT-001')).toBeLessThan(y('DT-002'))
    expect(y('DT-004')).toBeLessThan(y('DT-003'))
  })

  it.each([
    [7, 300, 0.18],
    [456, 300, 0.45],
    [789, 300, 0.05],
  ])('keeps every drawing rule on random diagrams (seed %i)', (seed, rounds, density) => {
    const problems = randomDiagrams(seed, rounds, density).flatMap((items, round) =>
      diagramViolations(layoutEntities(items)).map((problem) => `round ${round}: ${problem}`),
    )
    expect(problems).toEqual([])
  })

  it('lays a cycle out left to right and draws the closing edge above the diagram', () => {
    const layout = layoutEntities([
      entity('DT-001', 'a', [{ target: 'DT-002', cardinality: '1-N' }]),
      entity('DT-002', 'b', [{ target: 'DT-003', cardinality: '1-N' }]),
      entity('DT-003', 'c', [{ target: 'DT-001', cardinality: '1-1' }]),
    ])
    expect(layout.nodes.map((node) => node.column)).toEqual([0, 1, 2])
    const closing = layout.edges.find((edge) => edge.source === 'DT-003')
    const top = Math.min(...layout.nodes.map((node) => node.y))
    expect(closing?.points.some((point) => point.y < top)).toBe(true)
    expect(diagramViolations(layout)).toEqual([])
  })

  it('ignores relations to missing entities and survives cycles', () => {
    const layout = layoutEntities([
      entity('DT-001', 'a', [{ target: 'DT-002', cardinality: '1-1' }, { target: 'DT-009', cardinality: '1-N' }]),
      entity('DT-002', 'b', [{ target: 'DT-001', cardinality: '1-1' }]),
    ])
    expect(layout.edges.map((edge) => edge.target)).toEqual(['DT-002', 'DT-001'])
    expect(layout.nodes).toHaveLength(2)
  })

  it('keeps entities without relations in the first column', () => {
    const layout = layoutEntities([entity('DT-001', 'a'), entity('DT-002', 'b')])
    expect(layout.nodes.map((node) => node.column)).toEqual([0, 0])
    expect(layout.edges).toEqual([])
  })
})
