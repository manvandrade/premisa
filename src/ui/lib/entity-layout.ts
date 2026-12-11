import type { BoardItem } from './types'

export const ENTITY_WIDTH = 260
const COLUMN_GAP = 120
const ROW_GAP = 32
const HEADER_HEIGHT = 56
const FIELD_HEIGHT = 26
const PADDING = 16
const LANE_HEIGHT = 8
const SWEEPS = 8
const CORRIDOR_STEP = 24
const MARGIN_STEP = 12
const LABEL_ZONE = 52
const ARROW_ZONE = 20
const LANE_STEP = 16
const MIN_JOG = 24
const PORT_SPACING = 24
// Every horizontal run sits on a row of this grid, so two different heights always differ by at least one row.
const GRID = 24
const PORT_TOP = 48
const PORT_BOTTOM = 24

export type Point = { x: number; y: number }

export type EntityNodeLayout = {
  item: BoardItem
  column: number
  x: number
  y: number
  height: number
}

export type EntityEdgeLayout = {
  id: string
  source: string
  target: string
  label: string
  points: Point[]
  labelX: number
  labelY: number
}

export type EntityLayout = {
  nodes: EntityNodeLayout[]
  edges: EntityEdgeLayout[]
  width: number
  height: number
}

type Relation = { id: string; source: string; target: string; label: string }
type Slot = { key: string; column: number; height: number; y: number }

function snapUp(value: number): number {
  return Math.ceil(value / GRID) * GRID
}

export function entityHeight(item: BoardItem): number {
  return HEADER_HEIGHT + (item.fields?.length ?? 0) * FIELD_HEIGHT + PADDING
}

export function layoutEntities(items: BoardItem[]): EntityLayout {
  const ids = new Set(items.map((item) => item.id))
  const relations: Relation[] = items.flatMap((item) =>
    (item.relations ?? []).flatMap((relation, index) =>
      ids.has(relation.target)
        ? [{ id: `${item.id}-${relation.target}-${index}`, source: item.id, target: relation.target, label: relation.cardinality.replace('-', ':') }]
        : [],
    ),
  )

  const columns = columnsFor(items, relations)
  const forward = relations.filter((relation) => (columns.get(relation.target) ?? 0) > (columns.get(relation.source) ?? 0))
  const backward = relations.filter((relation) => !forward.includes(relation))

  const chains = new Map<string, string[]>()
  const layers: string[][] = []
  const slots = new Map<string, Slot>()
  const addSlot = (key: string, column: number, height: number) => {
    slots.set(key, { key, column, height, y: 0 })
    while (layers.length <= column) layers.push([])
    layers[column]?.push(key)
  }

  const degree = new Map<string, { in: number; out: number }>()
  for (const relation of relations) {
    const source = degree.get(relation.source) ?? { in: 0, out: 0 }
    source.out += 1
    degree.set(relation.source, source)
    const target = degree.get(relation.target) ?? { in: 0, out: 0 }
    target.in += 1
    degree.set(relation.target, target)
  }
  for (const item of [...items].sort((left, right) => left.id.localeCompare(right.id))) {
    const ends = degree.get(item.id)
    const portsNeeded = Math.max(ends?.in ?? 0, ends?.out ?? 0)
    addSlot(item.id, columns.get(item.id) ?? 0, snapUp(Math.max(entityHeight(item), HEADER_HEIGHT + (portsNeeded + 1) * MIN_JOG + PADDING)))
  }
  for (const relation of forward) {
    const from = columns.get(relation.source) ?? 0
    const to = columns.get(relation.target) ?? 0
    const chain = [relation.source]
    for (let column = from + 1; column < to; column += 1) {
      const key = `${relation.id}#${column}`
      addSlot(key, column, LANE_HEIGHT)
      chain.push(key)
    }
    chain.push(relation.target)
    chains.set(relation.id, chain)
  }

  orderLayers(layers, [...chains.values()])
  const height = placeSlots(layers, slots)

  const backOrder = [...backward].sort((left, right) => left.id.localeCompare(right.id))
  const offsetY = backOrder.length > 0 ? (backOrder.length + 1) * CORRIDOR_STEP : 0
  const center = (key: string) => {
    const slot = slots.get(key)
    return slot ? offsetY + slot.y + slot.height / 2 : 0
  }

  const ports = assignPorts(items, slots, chains, backward, center, offsetY)
  straighten(forward, backOrder, chains, columns, slots, layers, height, ports, center)

  // Heights first: every part runs from the right side of one column to the left side of the next.
  const lanes = new Map<number, { id: string; from: number; to: number }[]>()
  const addLane = (column: number, id: string, from: number, to: number) => lanes.set(column, [...(lanes.get(column) ?? []), { id, from, to }])
  const parts = new Map<string, { column: number; from: number; to: number }[]>()
  for (const relation of forward) {
    const chain = chains.get(relation.id) ?? []
    const heights = chain.map((key, index) =>
      index === 0 ? (ports.out.get(relation.id) ?? center(key)) : index === chain.length - 1 ? (ports.in.get(relation.id) ?? center(key)) : center(key),
    )
    const first = columns.get(relation.source) ?? 0
    const list = heights.slice(1).map((to, index) => ({ column: first + index, from: heights[index] ?? to, to }))
    for (const part of list) if (part.from !== part.to) addLane(part.column, relation.id, part.from, part.to)
    parts.set(relation.id, list)
  }

  // Relations that close a cycle leave rightwards, climb to a corridor of their own above the diagram and come back down.
  const corridor = new Map<string, number>()
  backOrder.forEach((relation, index) => {
    const y = offsetY - (index + 1) * CORRIDOR_STEP
    corridor.set(relation.id, y)
    addLane(columns.get(relation.source) ?? 0, `${relation.id}:out`, ports.out.get(relation.id) ?? center(relation.source), y)
    addLane((columns.get(relation.target) ?? 0) - 1, `${relation.id}:in`, y, ports.in.get(relation.id) ?? center(relation.target))
  })

  // Each gap keeps a label strip on its left, free of vertical lanes, and widens to fit its lanes.
  const gapWidth = (column: number) => Math.max(COLUMN_GAP, LABEL_ZONE + ARROW_ZONE + ((lanes.get(column)?.length ?? 0) + 1) * LANE_STEP)
  const leftLanes = lanes.get(-1)?.length ?? 0
  const offsetX = leftLanes > 0 ? leftLanes * LANE_STEP + ARROW_ZONE : 0
  const starts = [offsetX]
  for (let column = 0; column < layers.length; column += 1) starts.push((starts[column] ?? 0) + ENTITY_WIDTH + gapWidth(column))
  const columnX = (column: number) => starts[column] ?? 0

  const laneX = new Map<string, number>()
  for (const [column, entries] of lanes) {
    const sorted = orderLanes(entries)
    sorted.forEach((entry, index) => {
      const zone = gapWidth(column) - LABEL_ZONE - ARROW_ZONE
      const x =
        column < 0
          ? LANE_STEP / 2 + index * LANE_STEP
          : columnX(column) + ENTITY_WIDTH + LABEL_ZONE + Math.round((zone * (index + 1)) / (sorted.length + 1))
      laneX.set(`${entry.id}@${column}`, x)
    })
  }

  const edges: EntityEdgeLayout[] = []
  for (const relation of relations) {
    const source = slots.get(relation.source)
    const target = slots.get(relation.target)
    if (!source || !target) continue
    const startX = columnX(source.column) + ENTITY_WIDTH
    const startY = ports.out.get(relation.id) ?? center(relation.source)
    const points: Point[] = []
    const push = (point: Point) => {
      const last = points.at(-1)
      if (!last || last.x !== point.x || last.y !== point.y) points.push(point)
    }
    const list = parts.get(relation.id)
    if (list) {
      for (const part of list) {
        const from = { x: columnX(part.column) + ENTITY_WIDTH, y: part.from }
        const to = { x: columnX(part.column + 1), y: part.to }
        const x = laneX.get(`${relation.id}@${part.column}`)
        for (const point of x === undefined ? [from, to] : [from, { x, y: from.y }, { x, y: to.y }, to]) push(point)
      }
    } else {
      const endX = columnX(target.column)
      const endY = ports.in.get(relation.id) ?? center(relation.target)
      const top = corridor.get(relation.id) ?? 0
      const exitX = laneX.get(`${relation.id}:out@${source.column}`) ?? startX
      const entryX = laneX.get(`${relation.id}:in@${target.column - 1}`) ?? endX
      for (const point of [
        { x: startX, y: startY },
        { x: exitX, y: startY },
        { x: exitX, y: top },
        { x: entryX, y: top },
        { x: entryX, y: endY },
        { x: endX, y: endY },
      ])
        push(point)
    }
    edges.push({ ...relation, points, labelX: startX + LABEL_ZONE / 2, labelY: startY })
  }

  const nodes: EntityNodeLayout[] = items
    .map((item) => {
      const slot = slots.get(item.id)
      return { item, column: slot?.column ?? 0, x: columnX(slot?.column ?? 0), y: offsetY + (slot?.y ?? 0), height: slot?.height ?? entityHeight(item) }
    })
    .sort((left, right) => left.column - right.column || left.y - right.y)

  const bottom = Math.max(height, ...[...slots.values()].map((slot) => slot.y + slot.height))
  const right = Math.max(0, ...nodes.map((node) => node.x + ENTITY_WIDTH), ...edges.flatMap((edge) => edge.points.map((point) => point.x + MARGIN_STEP)))
  const width = nodes.length === 0 ? 0 : right
  return { nodes, edges, width, height: bottom + offsetY }
}

function columnsFor(items: BoardItem[], relations: Relation[]): Map<string, number> {
  const outgoing = new Map<string, Relation[]>()
  for (const relation of relations) outgoing.set(relation.source, [...(outgoing.get(relation.source) ?? []), relation])

  // Depth-first search drops the relations that close a cycle; the rest is acyclic.
  const state = new Map<string, 'open' | 'done'>()
  const acyclic: Relation[] = []
  const visit = (id: string) => {
    state.set(id, 'open')
    for (const relation of outgoing.get(id) ?? []) {
      const next = state.get(relation.target)
      if (next === 'open') continue
      acyclic.push(relation)
      if (next === undefined) visit(relation.target)
    }
    state.set(id, 'done')
  }
  for (const item of [...items].sort((left, right) => left.id.localeCompare(right.id))) if (!state.has(item.id)) visit(item.id)

  const columns = new Map(items.map((item) => [item.id, 0]))
  for (let pass = 0; pass < items.length; pass += 1) {
    let changed = false
    for (const relation of acyclic) {
      const next = (columns.get(relation.source) ?? 0) + 1
      if (next > (columns.get(relation.target) ?? 0)) {
        columns.set(relation.target, next)
        changed = true
      }
    }
    if (!changed) break
  }
  return columns
}

function orderLayers(layers: string[][], chains: string[][]) {
  const before = new Map<string, string[]>()
  const after = new Map<string, string[]>()
  for (const chain of chains) {
    chain.slice(1).forEach((key, index) => {
      const previous = chain[index] ?? ''
      before.set(key, [...(before.get(key) ?? []), previous])
      after.set(previous, [...(after.get(previous) ?? []), key])
    })
  }

  const reorder = (layer: string[], reference: string[] | undefined, neighbours: Map<string, string[]>) => {
    if (!reference) return layer
    const position = new Map(reference.map((key, index) => [key, index]))
    const weight = new Map(
      layer.map((key, index) => {
        const linked = (neighbours.get(key) ?? []).flatMap((other) => (position.has(other) ? [position.get(other) ?? 0] : []))
        return [key, linked.length === 0 ? index : linked.reduce((sum, value) => sum + value, 0) / linked.length]
      }),
    )
    return [...layer].sort((left, right) => (weight.get(left) ?? 0) - (weight.get(right) ?? 0))
  }

  let best = layers.map((layer) => [...layer])
  let fewest = countCrossings(layers, after)
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep += 1) {
    if (sweep % 2 === 0) {
      for (let column = 1; column < layers.length; column += 1) layers[column] = reorder(layers[column] ?? [], layers[column - 1], before)
    } else {
      for (let column = layers.length - 2; column >= 0; column -= 1) layers[column] = reorder(layers[column] ?? [], layers[column + 1], after)
    }
    const crossings = countCrossings(layers, after)
    if (crossings < fewest) {
      fewest = crossings
      best = layers.map((layer) => [...layer])
    }
  }
  best.forEach((layer, column) => {
    layers[column] = layer
  })
}

function countCrossings(layers: string[][], after: Map<string, string[]>): number {
  let total = 0
  for (let column = 0; column + 1 < layers.length; column += 1) {
    const next = new Map((layers[column + 1] ?? []).map((key, index) => [key, index]))
    const links = (layers[column] ?? []).flatMap((key, index) =>
      (after.get(key) ?? []).flatMap((other) => (next.has(other) ? [[index, next.get(other) ?? 0] as const] : [])),
    )
    for (let left = 0; left < links.length; left += 1) {
      for (let right = left + 1; right < links.length; right += 1) {
        const [a1, b1] = links[left] ?? [0, 0]
        const [a2, b2] = links[right] ?? [0, 0]
        if ((a1 - a2) * (b1 - b2) < 0) total += 1
      }
    }
  }
  return total
}

function placeSlots(layers: string[][], slots: Map<string, Slot>): number {
  const heights = layers.map((layer) => {
    let y = 0
    for (const key of layer) {
      const slot = slots.get(key)
      if (!slot) continue
      slot.y = y
      y += slot.height + ROW_GAP
    }
    return Math.max(0, y - ROW_GAP)
  })
  const height = Math.max(0, ...heights)
  layers.forEach((layer, column) => {
    const offset = Math.round((height - (heights[column] ?? 0)) / 2)
    for (const key of layer) {
      const slot = slots.get(key)
      if (!slot) continue
      slot.y += offset
      if (slot.height !== LANE_HEIGHT) slot.y = Math.round(slot.y / GRID) * GRID
    }
  })
  return height
}

function assignPorts(
  items: BoardItem[],
  slots: Map<string, Slot>,
  chains: Map<string, string[]>,
  backward: Relation[],
  center: (key: string) => number,
  offsetY: number,
) {
  const outgoing = new Map<string, { id: string; toward: number }[]>()
  const incoming = new Map<string, { id: string; toward: number }[]>()
  const push = (map: Map<string, { id: string; toward: number }[]>, key: string, id: string, toward: number) => {
    map.set(key, [...(map.get(key) ?? []), { id, toward }])
  }
  for (const [id, chain] of chains) {
    push(outgoing, chain[0] ?? '', id, center(chain[1] ?? ''))
    push(incoming, chain.at(-1) ?? '', id, center(chain.at(-2) ?? ''))
  }
  for (const relation of backward) {
    push(outgoing, relation.source, relation.id, -1)
    push(incoming, relation.target, relation.id, -1)
  }

  const spread = (map: Map<string, { id: string; toward: number }[]>, order: Map<string, string[]>) => {
    const result = new Map<string, number>()
    for (const item of items) {
      const slot = slots.get(item.id)
      const entries = map.get(item.id)
      if (!slot || !entries) continue
      const top = offsetY + slot.y + PORT_TOP
      const span = slot.height - PORT_TOP - PORT_BOTTOM
      const sorted = [...entries].sort((left, right) => left.toward - right.toward)
      order.set(item.id, sorted.map((entry) => entry.id))
      sorted.forEach((entry, index) => result.set(entry.id, Math.round(top + (span * (index + 1)) / (entries.length + 1))))
    }
    return result
  }

  const outOrder = new Map<string, string[]>()
  const inOrder = new Map<string, string[]>()
  return { out: spread(outgoing, outOrder), in: spread(incoming, inOrder), outOrder, inOrder, offsetY }
}

type Ports = ReturnType<typeof assignPorts>

function straighten(
  forward: Relation[],
  backward: Relation[],
  chains: Map<string, string[]>,
  columns: Map<string, number>,
  slots: Map<string, Slot>,
  layers: string[][],
  height: number,
  ports: Ports,
  center: (key: string) => number,
) {
  // Free interval [lower, upper] where an anchor may sit without overlapping its neighbours.
  const portRoom = (side: 'out' | 'in', node: string, id: string): [number, number] | undefined => {
    const slot = slots.get(node)
    if (!slot) return undefined
    const map = side === 'out' ? ports.out : ports.in
    const order = (side === 'out' ? ports.outOrder : ports.inOrder).get(node) ?? []
    const index = order.indexOf(id)
    const previous = map.get(order[index - 1] ?? '')
    const next = map.get(order[index + 1] ?? '')
    const lower = Math.max(ports.offsetY + slot.y + PORT_TOP, previous === undefined ? -Infinity : previous + PORT_SPACING)
    const upper = Math.min(ports.offsetY + slot.y + slot.height - PORT_BOTTOM, next === undefined ? Infinity : next - PORT_SPACING)
    return lower <= upper ? [lower, upper] : undefined
  }

  const laneRoom = (key: string): [number, number] | undefined => {
    const slot = slots.get(key)
    if (!slot) return undefined
    const layer = layers[slot.column] ?? []
    const index = layer.indexOf(key)
    const previous = slots.get(layer[index - 1] ?? '')
    const next = slots.get(layer[index + 1] ?? '')
    const clearance = (other: Slot) => (other.height === LANE_HEIGHT ? PORT_SPACING - LANE_HEIGHT : ROW_GAP / 2)
    const half = LANE_HEIGHT / 2
    const lower = ports.offsetY + (previous ? previous.y + previous.height + clearance(previous) : 0) + half
    const upper = ports.offsetY + (next ? next.y - clearance(next) - LANE_HEIGHT : Infinity) + half
    return lower <= upper ? [lower, upper] : undefined
  }

  const room = (chain: string[], relation: Relation, index: number) =>
    index === 0
      ? portRoom('out', relation.source, relation.id)
      : index === chain.length - 1
        ? portRoom('in', relation.target, relation.id)
        : laneRoom(chain[index] ?? '')

  const anchorY = (chain: string[], relation: Relation, index: number) =>
    index === 0 ? (ports.out.get(relation.id) ?? 0) : index === chain.length - 1 ? (ports.in.get(relation.id) ?? 0) : center(chain[index] ?? '')

  const place = (chain: string[], relation: Relation, index: number, y: number) => {
    if (index === 0) ports.out.set(relation.id, y)
    else if (index === chain.length - 1) ports.in.set(relation.id, y)
    else {
      const slot = slots.get(chain[index] ?? '')
      if (slot) slot.y = y - ports.offsetY - LANE_HEIGHT / 2
    }
  }

  // Moves one anchor so that its segment with `other` is straight or bends by at least MIN_JOG.
  const fit = (chain: string[], relation: Relation, index: number, other: number): boolean => {
    const free = room(chain, relation, index)
    if (!free) return false
    const [lower, upper] = free
    if (other >= lower && other <= upper) {
      place(chain, relation, index, other)
      return true
    }
    const current = anchorY(chain, relation, index)
    const candidates = [current, other + MIN_JOG, other - MIN_JOG, lower, upper].filter(
      (y) => y >= lower && y <= upper && Math.abs(y - other) >= MIN_JOG,
    )
    if (candidates.length === 0) return false
    const best = candidates.reduce((left, right) => (Math.abs(right - current) < Math.abs(left - current) ? right : left))
    place(chain, relation, index, best)
    return true
  }

  const settle = (chain: string[], relation: Relation, index: number) => {
    const fixed = anchorY(chain, relation, index - 1)
    const current = anchorY(chain, relation, index)
    if (current === fixed) return
    const free = room(chain, relation, index)
    if (free && fixed >= free[0] && fixed <= free[1]) {
      place(chain, relation, index, fixed)
      return
    }
    const back = room(chain, relation, index - 1)
    if (back && current >= back[0] && current <= back[1] && index - 1 === 0) {
      place(chain, relation, index - 1, current)
      return
    }
    if (Math.abs(current - fixed) >= MIN_JOG) return
    if (fit(chain, relation, index, fixed)) return
    fit(chain, relation, index - 1, current)
  }

  // A long edge is laid out as few straight runs as possible; runs that cannot meet step by at least MIN_JOG.
  const straightenRuns = (chain: string[], relation: Relation) => {
    const lanes = chain.slice(1, -1)
    const rooms = lanes.map((key) => laneRoom(key))
    if (lanes.length === 0 || rooms.some((free) => !free)) return
    const runs: { start: number; end: number; lower: number; upper: number }[] = []
    rooms.forEach((free, index) => {
      const [lower, upper] = free ?? [0, 0]
      const run = runs.at(-1)
      if (run && Math.max(run.lower, lower) <= Math.min(run.upper, upper)) {
        run.end = index
        run.lower = Math.max(run.lower, lower)
        run.upper = Math.min(run.upper, upper)
      } else runs.push({ start: index, end: index, lower, upper })
    })
    let previous = ports.out.get(relation.id) ?? 0
    runs.forEach((run, index) => {
      let y = Math.min(run.upper, Math.max(run.lower, previous))
      if (y !== previous && Math.abs(y - previous) < MIN_JOG) {
        const away = y > previous ? previous + MIN_JOG : previous - MIN_JOG
        if (away >= run.lower && away <= run.upper) y = away
        else if (index === 0 && movePortTo('out', relation, y)) previous = y
      }
      for (let lane = run.start; lane <= run.end; lane += 1) place(chain, relation, lane + 1, y)
      previous = y
    })
  }

  const movePortTo = (side: 'out' | 'in', relation: Relation, y: number) => {
    const free = portRoom(side, side === 'out' ? relation.source : relation.target, relation.id)
    if (!free || y < free[0] || y > free[1]) return false
    ;(side === 'out' ? ports.out : ports.in).set(relation.id, y)
    return true
  }

  const sorted = [...forward].sort((left, right) => left.id.localeCompare(right.id))
  for (const relation of sorted) straightenRuns(chains.get(relation.id) ?? [], relation)
  for (let pass = 0; pass < 3; pass += 1) {
    for (const relation of sorted) {
      const chain = chains.get(relation.id) ?? []
      for (let index = 1; index < chain.length; index += 1) settle(chain, relation, index)
    }
  }

  for (const map of [ports.out, ports.in]) for (const [id, y] of map) map.set(id, Math.round(y / GRID) * GRID)
  for (const slot of slots.values()) {
    if (slot.height === LANE_HEIGHT) slot.y = Math.round((ports.offsetY + slot.y + LANE_HEIGHT / 2) / GRID) * GRID - ports.offsetY - LANE_HEIGHT / 2
  }

  // Inside one gap, lanes are ordered so that an outgoing stub never shares a row with an incoming stub on its right.
  // When no order can do that (a cycle, or a straight run on a stub's row), one end moves a grid row.
  type Stub = { relation: Relation; chain: string[]; index: number } | { from: number; to: number }
  const stubHeights = (stub: Stub) =>
    'chain' in stub ? { from: anchorY(stub.chain, stub.relation, stub.index), to: anchorY(stub.chain, stub.relation, stub.index + 1) } : stub
  for (let pass = 0; pass < 8; pass += 1) {
    const gaps = new Map<number, Stub[]>()
    const add = (gap: number, stub: Stub) => gaps.set(gap, [...(gaps.get(gap) ?? []), stub])
    for (const relation of sorted) {
      const chain = chains.get(relation.id) ?? []
      const first = columns.get(relation.source) ?? 0
      for (let index = 0; index + 1 < chain.length; index += 1) add(first + index, { relation, chain, index })
    }
    backward.forEach((relation, index) => {
      const corridorRow = -GRID * (index + 1) - 100000
      add(columns.get(relation.source) ?? 0, { from: ports.out.get(relation.id) ?? 0, to: corridorRow })
      add((columns.get(relation.target) ?? 0) - 1, { from: corridorRow, to: ports.in.get(relation.id) ?? 0 })
    })

    let changed = false
    for (const stubs of gaps.values()) {
      const stuck = unorderable(stubs.map(stubHeights))
      const movable = stuck.map((index) => stubs[index]).filter((stub): stub is Extract<Stub, { chain: string[] }> => !!stub && 'chain' in stub)
      const moved = movable.some((stub) =>
        [stub.index + 1, stub.index].some((index) =>
          [GRID, -GRID, 2 * GRID, -2 * GRID].some((step) => {
            const y = anchorY(stub.chain, stub.relation, index) + step
            const free = room(stub.chain, stub.relation, index)
            if (!free || y < free[0] || y > free[1]) return false
            place(stub.chain, stub.relation, index, y)
            return true
          }),
        ),
      )
      if (moved) changed = true
    }
    if (!changed) break
  }
}

// Lane order inside a gap: an entry whose outgoing stub sits on another entry's incoming row goes to its left.
function laneConstraints(entries: { from: number; to: number }[]): Map<number, number[]> {
  const before = new Map<number, number[]>()
  entries.forEach((left, leftIndex) => {
    if (left.from === left.to) return
    entries.forEach((right, rightIndex) => {
      if (leftIndex === rightIndex || right.from === right.to || left.from !== right.to) return
      before.set(rightIndex, [...(before.get(rightIndex) ?? []), leftIndex])
    })
  })
  return before
}

// Indexes of entries that no lane order can keep apart.
function unorderable(entries: { from: number; to: number }[]): number[] {
  const stuck = new Set<number>()
  entries.forEach((straight, straightIndex) => {
    if (straight.from !== straight.to) return
    entries.forEach((other, otherIndex) => {
      if (otherIndex !== straightIndex && (other.from === straight.from || other.to === straight.from)) {
        stuck.add(straightIndex)
        stuck.add(otherIndex)
      }
    })
  })
  const lanes = entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.from !== entry.to)
  const order = topological(lanes.map(({ entry }) => entry))
  if (order.length < lanes.length) {
    const placed = new Set(order)
    lanes.forEach(({ index }, position) => {
      if (!placed.has(position)) stuck.add(index)
    })
  }
  return [...stuck]
}

function topological(entries: { from: number; to: number }[]): number[] {
  const before = laneConstraints(entries)
  const placed = new Set<number>()
  const order: number[] = []
  const byHeight = entries.map((_, index) => index).sort((left, right) => (entries[left]?.from ?? 0) - (entries[right]?.from ?? 0) || (entries[left]?.to ?? 0) - (entries[right]?.to ?? 0))
  while (order.length < entries.length) {
    const next = byHeight.find((index) => !placed.has(index) && (before.get(index) ?? []).every((other) => placed.has(other)))
    if (next === undefined) break
    placed.add(next)
    order.push(next)
  }
  return order
}

function orderLanes<T extends { from: number; to: number }>(entries: T[]): T[] {
  const order = topological(entries)
  const placed = new Set(order)
  const rest = entries.map((_, index) => index).filter((index) => !placed.has(index))
  return [...order, ...rest].flatMap((index) => (entries[index] ? [entries[index]] : []))
}
