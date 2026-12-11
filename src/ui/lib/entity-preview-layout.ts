import { Graph, layout } from '@dagrejs/dagre'
import type { BoardItem } from './types'

export const PREVIEW_NODE_WIDTH = 152
export const PREVIEW_NODE_HEIGHT = 56
const NODE_GAP = 28
const RANK_GAP = 88
// Room around the nodes for the cardinality labels that sit outside them.
const PADDING = 20
const LABEL_OFFSET = 11

export type PreviewDirection = 'LR' | 'TB'
export type PreviewSide = 'left' | 'right' | 'top' | 'bottom'

export type PreviewPort = { id: string; side: PreviewSide; offset: number; kind: 'source' | 'target' }

export type PreviewRelation = { id: string; source: string; target: string; sourceLabel: string; targetLabel: string }

export type PreviewEnd = { port: string; label: string; labelX: number; labelY: number }

export type PreviewEdge = { id: string; source: string; target: string; from: PreviewEnd; to: PreviewEnd }

export type PreviewNode = { item: BoardItem; x: number; y: number; ports: PreviewPort[] }

export type PreviewLayout = {
  direction: PreviewDirection
  nodes: PreviewNode[]
  edges: PreviewEdge[]
  width: number
  height: number
}

/** Relations between the given entities, one per pair, read as `source cardinality target`. */
export function previewRelations(items: readonly BoardItem[]): PreviewRelation[] {
  const ids = new Set(items.map((item) => item.id))
  const seen = new Set<string>()
  const relations: PreviewRelation[] = []
  for (const item of items) {
    for (const relation of item.relations ?? []) {
      if (!ids.has(relation.target) || relation.target === item.id) continue
      const pair = [item.id, relation.target].sort().join('|')
      if (seen.has(pair)) continue
      seen.add(pair)
      const [sourceLabel = '1', targetLabel = 'N'] = relation.cardinality.split('-')
      relations.push({ id: `${item.id}-${relation.target}`, source: item.id, target: relation.target, sourceLabel, targetLabel })
    }
  }
  return relations
}

type Box = { x: number; y: number }
type End = { relation: PreviewRelation; node: string; other: string; kind: 'source' | 'target' }

/** Lays the entities out with dagre and spreads each side's connections so no two share a point. */
export function layoutEntityPreview(items: readonly BoardItem[], direction: PreviewDirection): PreviewLayout {
  const relations = previewRelations(items)
  const graph = new Graph()
  graph.setGraph({ rankdir: direction, nodesep: NODE_GAP, ranksep: RANK_GAP, marginx: PADDING, marginy: PADDING })
  graph.setDefaultEdgeLabel(() => ({}))
  for (const item of items) graph.setNode(item.id, { width: PREVIEW_NODE_WIDTH, height: PREVIEW_NODE_HEIGHT })
  for (const relation of relations) graph.setEdge(relation.source, relation.target)
  layout(graph)

  const boxes = new Map<string, Box>()
  for (const item of items) {
    const node = graph.node(item.id) as { x: number; y: number }
    boxes.set(item.id, { x: node.x - PREVIEW_NODE_WIDTH / 2, y: node.y - PREVIEW_NODE_HEIGHT / 2 })
  }

  const ends = new Map<string, Map<PreviewSide, End[]>>()
  for (const relation of relations) {
    const pair: [End, End] = [
      { relation, node: relation.source, other: relation.target, kind: 'source' },
      { relation, node: relation.target, other: relation.source, kind: 'target' },
    ]
    for (const end of pair) {
      const side = facing(boxes.get(end.node)!, boxes.get(end.other)!)
      const sides = ends.get(end.node) ?? new Map<PreviewSide, End[]>()
      sides.set(side, [...(sides.get(side) ?? []), end])
      ends.set(end.node, sides)
    }
  }

  const ports = new Map<string, PreviewPort[]>()
  const placed = new Map<string, PreviewEnd>()
  for (const [node, sides] of ends) {
    const box = boxes.get(node)!
    for (const [side, list] of sides) {
      const vertical = side === 'left' || side === 'right'
      // Order by where the other end lies so the lines leaving one side do not cross.
      const sorted = [...list].sort((a, b) => {
        const ba = boxes.get(a.other)!
        const bb = boxes.get(b.other)!
        return vertical ? ba.y - bb.y : ba.x - bb.x
      })
      sorted.forEach((end, index) => {
        const offset = (index + 1) / (sorted.length + 1)
        const id = `${end.kind}-${end.relation.id}`
        ports.set(node, [...(ports.get(node) ?? []), { id, side, offset, kind: end.kind }])
        const point = portPoint(box, side, offset)
        const label = end.kind === 'source' ? end.relation.sourceLabel : end.relation.targetLabel
        placed.set(id, { port: id, label, ...labelPoint(point, side) })
      })
    }
  }

  const endFor = (relation: PreviewRelation, kind: 'source' | 'target') => placed.get(`${kind}-${relation.id}`)!

  const size = graph.graph() as { width?: number; height?: number }
  return {
    direction,
    nodes: items.map((item) => ({ item, ...boxes.get(item.id)!, ports: ports.get(item.id) ?? [] })),
    edges: relations.map((relation) => ({
      id: relation.id,
      source: relation.source,
      target: relation.target,
      from: endFor(relation, 'source'),
      to: endFor(relation, 'target'),
    })),
    width: Math.ceil(size.width ?? PREVIEW_NODE_WIDTH + PADDING * 2),
    height: Math.ceil(size.height ?? PREVIEW_NODE_HEIGHT + PADDING * 2),
  }
}

/** The side of `box` that looks at `other`: across the wider gap. */
function facing(box: Box, other: Box): PreviewSide {
  const dx = other.x - box.x
  const dy = other.y - box.y
  const horizontalGap = Math.abs(dx) - PREVIEW_NODE_WIDTH
  const verticalGap = Math.abs(dy) - PREVIEW_NODE_HEIGHT
  if (horizontalGap >= verticalGap) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'bottom' : 'top'
}

function portPoint(box: Box, side: PreviewSide, offset: number): Box {
  if (side === 'left') return { x: box.x, y: box.y + PREVIEW_NODE_HEIGHT * offset }
  if (side === 'right') return { x: box.x + PREVIEW_NODE_WIDTH, y: box.y + PREVIEW_NODE_HEIGHT * offset }
  if (side === 'top') return { x: box.x + PREVIEW_NODE_WIDTH * offset, y: box.y }
  return { x: box.x + PREVIEW_NODE_WIDTH * offset, y: box.y + PREVIEW_NODE_HEIGHT }
}

/** Just outside the port, beside the line rather than on it. */
function labelPoint(point: Box, side: PreviewSide): { labelX: number; labelY: number } {
  if (side === 'left') return { labelX: point.x - LABEL_OFFSET, labelY: point.y - LABEL_OFFSET }
  if (side === 'right') return { labelX: point.x + LABEL_OFFSET, labelY: point.y - LABEL_OFFSET }
  if (side === 'top') return { labelX: point.x + LABEL_OFFSET, labelY: point.y - LABEL_OFFSET }
  return { labelX: point.x + LABEL_OFFSET, labelY: point.y + LABEL_OFFSET }
}

/** The zoom that fits a layout into `width`, never above 1. */
export function previewZoom(layout: Pick<PreviewLayout, 'width'>, width: number): number {
  return width > 0 ? Math.min(1, width / layout.width) : 1
}

/** Left to right while it fits; top to bottom when that keeps the entities larger. */
export function pickPreviewLayout(wide: PreviewLayout, tall: PreviewLayout, width: number): PreviewLayout {
  const wideZoom = previewZoom(wide, width)
  return wideZoom >= 1 || wideZoom >= previewZoom(tall, width) ? wide : tall
}
