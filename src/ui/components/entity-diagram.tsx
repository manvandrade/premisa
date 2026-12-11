import { BaseEdge, Handle, MarkerType, Position, ReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { useMemo } from 'react'
import { ENTITY_WIDTH, layoutEntities, type Point } from '@/lib/entity-layout'
import type { BoardItem } from '@/lib/types'
import '@xyflow/react/dist/style.css'

const edgeStyle = { stroke: '#d1d5dc', strokeWidth: 1.25 }
const markerEnd = { type: MarkerType.ArrowClosed, color: '#99a1af', width: 16, height: 16 }
const labelStyle = { fill: '#99a1af', fontSize: 12, fontWeight: 500 }
const labelBg = { fill: '#ffffff' }
const hiddenHandle = '!size-1 !border-0 !bg-transparent'

type EntityData = { item: BoardItem; height: number; selected: boolean; onSelect: (id: string) => void }
type RouteData = { points: Point[]; labelX: number; labelY: number }

export function EntityDiagram({
  items,
  selectedId,
  onSelect,
}: {
  items: BoardItem[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const layout = useMemo(() => layoutEntities(items), [items])
  const nodes: Node[] = layout.nodes.map((node) => ({
    id: node.item.id,
    type: 'entity',
    position: { x: node.x, y: node.y },
    data: { item: node.item, height: node.height, selected: node.item.id === selectedId, onSelect } satisfies EntityData,
    draggable: false,
  }))
  const edges: Edge[] = layout.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    type: 'route',
    data: { points: edge.points, labelX: edge.labelX, labelY: edge.labelY } satisfies RouteData,
    style: edgeStyle,
    markerEnd,
    labelStyle,
    labelBgStyle: labelBg,
    labelBgPadding: [6, 2] as [number, number],
    labelBgBorderRadius: 4,
  }))

  return (
    <div className="-mx-4 overflow-x-auto overscroll-x-contain px-4">
    <div className="overflow-hidden" style={{ height: layout.height + 24, minWidth: layout.width + 24 }}>
      <ReactFlow
        key={items.map((item) => `${item.id}:${(item.relations ?? []).map((relation) => relation.target).join(',')}`).join('|')}
        className="decision-flow"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.02, maxZoom: 1 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        proOptions={{ hideAttribution: true }}
      />
    </div>
    </div>
  )
}

function EntityNode({ data }: NodeProps) {
  const { item, height, selected, onSelect } = data as EntityData
  const proposed = item.status === 'propuesto'
  const tone = proposed ? 'border-dashed border-[#d4a04a] bg-[#fff8e8]' : 'border-gray-200 bg-white'
  return (
    <button
      type="button"
      style={{ width: ENTITY_WIDTH, height }}
      className={`pointer-events-auto! flex cursor-pointer flex-col overflow-hidden rounded-xl border p-3 text-left ${tone} ${selected ? 'ring-2 ring-gray-900/15' : ''}`}
      onClick={() => onSelect(item.id)}
    >
      <Handle type="target" position={Position.Left} className={hiddenHandle} />
      <span className="flex items-center gap-2">
        <span className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-gray-600">{item.id}</span>
        <span className="truncate font-semibold text-gray-900">{item.title}</span>
        {proposed ? <span className="ml-auto rounded bg-[#fbf3dc] px-1.5 py-0.5 text-xs font-medium text-[#9a6b12]">Propuesto</span> : null}
      </span>
      <ul className="mt-3 space-y-1.5 text-sm">
        {(item.fields ?? []).map((field) => (
          <li key={field.name} className="flex justify-between gap-3">
            <span className="truncate text-gray-900">{field.name}</span>
            <span className="shrink-0 text-gray-400">{field.type}</span>
          </li>
        ))}
      </ul>
      <Handle type="source" position={Position.Right} className={hiddenHandle} />
    </button>
  )
}

function RouteEdge({ id, data, markerEnd, style, label, labelStyle, labelBgStyle, labelBgPadding, labelBgBorderRadius }: EdgeProps) {
  const { points, labelX, labelY } = data as RouteData
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ')
  return (
    <BaseEdge
      id={id}
      path={path}
      labelX={labelX}
      labelY={labelY}
      markerEnd={markerEnd}
      style={style}
      label={label}
      labelStyle={labelStyle}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding}
      labelBgBorderRadius={labelBgBorderRadius}
    />
  )
}

const nodeTypes = { entity: EntityNode }
const edgeTypes = { route: RouteEdge }
