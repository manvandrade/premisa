import { ENTITY_WIDTH, type EntityLayout, type Point } from '../../src/ui/lib/entity-layout'
import type { BoardItem } from '../../src/ui/lib/types'

export const MIN_JOG = 24
const LABEL_HALF_WIDTH = 20
const LABEL_HALF_HEIGHT = 11
const PARALLEL_CLEARANCE = 6
const MIN_LABEL_RUN = 40

type Segment = { edge: string; vertical: boolean; at: number; from: number; to: number }

export function segmentsOf(id: string, points: Point[]): Segment[] {
  return points.slice(1).flatMap((point, index) => {
    const start = points[index]
    if (!start) return []
    const vertical = start.x === point.x
    return [
      {
        edge: id,
        vertical,
        at: vertical ? point.x : point.y,
        from: Math.min(vertical ? start.y : start.x, vertical ? point.y : point.x),
        to: Math.max(vertical ? start.y : start.x, vertical ? point.y : point.x),
      },
    ]
  })
}

// Every rule a drawn diagram must keep, so that no line looks broken, hidden or merged.
export function diagramViolations(layout: EntityLayout): string[] {
  const problems: string[] = []
  const segments = layout.edges.flatMap((edge) => segmentsOf(edge.id, edge.points))

  for (const edge of layout.edges) {
    edge.points.slice(1).forEach((point, index) => {
      const start = edge.points[index]
      if (!start) return
      if (start.x !== point.x && start.y !== point.y) problems.push(`${edge.id}: diagonal segment`)
      if (start.x === point.x && Math.abs(start.y - point.y) < MIN_JOG) problems.push(`${edge.id}: jog of ${Math.abs(start.y - point.y)}px`)
    })

    for (const node of layout.nodes) {
      if (node.item.id === edge.source || node.item.id === edge.target) continue
      const crosses = segmentsOf(edge.id, edge.points).some((segment) =>
        segment.vertical
          ? segment.at > node.x && segment.at < node.x + ENTITY_WIDTH && segment.to > node.y && segment.from < node.y + node.height
          : segment.at > node.y && segment.at < node.y + node.height && segment.to > node.x && segment.from < node.x + ENTITY_WIDTH,
      )
      if (crosses) problems.push(`${edge.id}: crosses ${node.item.id}`)
    }

    const holder = segmentsOf(edge.id, edge.points).find(
      (segment) =>
        !segment.vertical &&
        segment.at === edge.labelY &&
        segment.from <= edge.labelX - LABEL_HALF_WIDTH &&
        segment.to >= edge.labelX + LABEL_HALF_WIDTH &&
        segment.to - segment.from >= MIN_LABEL_RUN,
    )
    if (!holder) problems.push(`${edge.id}: label does not sit on a straight horizontal run`)
  }

  for (let left = 0; left < segments.length; left += 1) {
    for (let right = left + 1; right < segments.length; right += 1) {
      const first = segments[left]
      const second = segments[right]
      if (!first || !second || first.edge === second.edge || first.vertical !== second.vertical) continue
      if (Math.abs(first.at - second.at) < PARALLEL_CLEARANCE && Math.min(first.to, second.to) - Math.max(first.from, second.from) > 0) {
        problems.push(`${first.edge} and ${second.edge}: share a stretch of line`)
      }
    }
  }

  const labels = layout.edges.map((edge) => ({
    edge: edge.id,
    left: edge.labelX - LABEL_HALF_WIDTH,
    right: edge.labelX + LABEL_HALF_WIDTH,
    top: edge.labelY - LABEL_HALF_HEIGHT,
    bottom: edge.labelY + LABEL_HALF_HEIGHT,
  }))
  for (const label of labels) {
    for (const segment of segments) {
      if (segment.edge === label.edge) continue
      const hit = segment.vertical
        ? segment.at > label.left && segment.at < label.right && segment.to > label.top && segment.from < label.bottom
        : segment.at > label.top && segment.at < label.bottom && segment.to > label.left && segment.from < label.right
      if (hit) problems.push(`${label.edge}: label covers ${segment.edge}`)
    }
    for (const other of labels) {
      if (other === label || other.edge < label.edge) continue
      if (other.left < label.right && other.right > label.left && other.top < label.bottom && other.bottom > label.top) {
        problems.push(`${label.edge}: label overlaps label of ${other.edge}`)
      }
    }
  }

  return problems
}

export function randomDiagrams(seed: number, rounds: number, density: number): BoardItem[][] {
  let state = seed
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
  const cardinalities = ['1-1', '1-N', 'N-N']
  return Array.from({ length: rounds }, () => {
    const count = 2 + Math.floor(random() * 11)
    const ids = Array.from({ length: count }, (_, index) => `DT-${String(index + 1).padStart(3, '0')}`)
    return ids.map(
      (id) =>
        ({
          id,
          title: id.toLowerCase(),
          type: 'DT',
          status: 'propuesto',
          source: 'sources/notas.md#L1',
          fields: Array.from({ length: 1 + Math.floor(random() * 10) }, (_, index) => ({ name: `f${index}`, type: 'string' })),
          relations: ids
            .filter((other) => other !== id && random() < density)
            .map((target) => ({ target, cardinality: cardinalities[Math.floor(random() * 3)] ?? '1-N' })),
        }) as BoardItem,
    )
  })
}
