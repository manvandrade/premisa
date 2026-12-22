import { Button } from '@/components/ui/button'
import { BaseEdge, Handle, MarkerType, Position, ReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { useMemo } from 'react'
import { ENTITY_WIDTH, layoutEntities, type Point } from '@/lib/entity-layout'
import type { BoardItem } from '@/lib/types'
import { IdPill } from '@/components/item-badges'
import { useUi } from '@/lib/language'
import '@xyflow/react/dist/style.css'

const edgeStyle = { stroke: 'var(--diagram-edge)', strokeWidth: 1.25 }
const markerEnd = { type: MarkerType.ArrowClosed, color: 'var(--diagram-label)', width: 16, height: 16 }
const labelStyle = { fill: 'var(--diagram-label)', fontSize: 12, fontWeight: 500 }
const labelBg = { fill: 'var(--diagram-surface)' }
// Relations of the selected entity: same accent and weight as its selection ring.
const activeEdgeStyle = { stroke: 'var(--selection)', strokeWidth: 2 }
const activeMarkerEnd = { type: MarkerType.ArrowClosed, color: 'var(--selection)', width: 16, height: 16 }
const activeLabelStyle = { fill: 'var(--selection-label)', fontSize: 12, fontWeight: 600 }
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
  const edges: Edge[] = layout.edges.map((edge) => {
    const active = edge.source === selectedId || edge.target === selectedId
    return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    type: 'route',
    data: { points: edge.points, labelX: edge.labelX, labelY: edge.labelY } satisfies RouteData,
    style: active ? activeEdgeStyle : edgeStyle,
    markerEnd: active ? activeMarkerEnd : markerEnd,
    labelStyle: active ? activeLabelStyle : labelStyle,
    labelBgStyle: labelBg,
    labelBgPadding: [6, 2] as [number, number],
    labelBgBorderRadius: 4,
    zIndex: active ? 1 : 0,
    }
  })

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
  const { t } = useUi()
  const { item, height, selected, onSelect } = data as EntityData
  const proposed = item.status === 'propuesto'
  const fill = proposed ? 'border-dashed bg-status-proposed-soft' : 'bg-white'
  // Selected: the --selection colour, with a soft 2 px halo like shadcn focus rings.
  const outline = selected
    ? 'border-selection ring-1 ring-selection/10'
    : proposed
      ? 'border-status-proposed-border hover:border-slate-500'
      : 'border-gray-200 hover:border-gray-300'
  return (
    <Button
      variant="surface"
      size="auto"
      style={{ width: ENTITY_WIDTH, height }}
      className={`pointer-events-auto! flex flex-col items-stretch justify-start gap-0 overflow-hidden rounded-xl border p-3 transition-[border-color,box-shadow] duration-150 ${fill} ${outline}`}
      onClick={() => onSelect(item.id)}
    >
      <Handle type="target" position={Position.Left} className={hiddenHandle} />
      <span className="flex items-center gap-2">
        <IdPill id={item.id} />
        <span className="truncate font-semibold text-gray-900">{item.title}</span>
        {proposed ? <span className="ml-auto rounded bg-status-proposed-soft px-1.5 py-0.5 text-xs font-medium text-status-proposed-text">{t('diagram.proposed')}</span> : null}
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
    </Button>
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
