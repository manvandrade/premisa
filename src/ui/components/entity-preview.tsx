import { BaseEdge, EdgeLabelRenderer, Handle, Position, ReactFlow, getSmoothStepPath, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  PREVIEW_NODE_HEIGHT,
  PREVIEW_NODE_WIDTH,
  layoutEntityPreview,
  pickPreviewLayout,
  previewRelations,
  previewZoom,
  type PreviewEnd,
  type PreviewPort,
  type PreviewSide,
} from '@/lib/entity-preview-layout'
import type { BoardItem } from '@/lib/types'
import { TruncatedText } from '@/components/truncated-text'
import { useUi } from '@/lib/language'
import '@xyflow/react/dist/style.css'

type EntityData = { item: BoardItem; ports: PreviewPort[] }
type RelationData = { from: PreviewEnd; to: PreviewEnd }

const positions: Record<PreviewSide, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
}

const proposedTone = 'border-dashed border-status-proposed-border bg-status-proposed-soft'
const confirmedTone = 'border-gray-200 bg-white'

/** Compact entity map for the board card: names, status and cardinalities, fitted to the card width. */
export function EntityPreviewDiagram({ items }: { items: BoardItem[] }) {
  const { t } = useUi()
  const relations = useMemo(() => previewRelations(items), [items])
  const titles = new Map(items.map((item) => [item.id, item.title]))
  const summary = (
    <ul className="sr-only">
      {relations.map((relation) => (
        <li key={relation.id}>
          {titles.get(relation.source)} {relation.sourceLabel} {t('entity.relTo')} {relation.targetLabel} {titles.get(relation.target)}
        </li>
      ))}
    </ul>
  )

  if (relations.length === 0) {
    return (
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.id} className={`rounded-xl border px-3 py-2 ${item.status === 'propuesto' ? proposedTone : confirmedTone}`}>
            <EntityLabel item={item} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <FittedFlow items={items} />
      {summary}
    </>
  )
}

function FittedFlow({ items }: { items: BoardItem[] }) {
  const container = useRef<HTMLDivElement>(null)
  const width = useWidth(container)
  const wide = useMemo(() => layoutEntityPreview(items, 'LR'), [items])
  const tall = useMemo(() => layoutEntityPreview(items, 'TB'), [items])
  const layout = pickPreviewLayout(wide, tall, width)
  const zoom = previewZoom(layout, width)
  const height = Math.ceil(layout.height * zoom)
  const viewport = { x: Math.max(0, (width - layout.width * zoom) / 2), y: 0, zoom }

  const nodes: Node[] = layout.nodes.map((node) => ({
    id: node.item.id,
    type: 'entity',
    position: { x: node.x, y: node.y },
    width: PREVIEW_NODE_WIDTH,
    height: PREVIEW_NODE_HEIGHT,
    data: { item: node.item, ports: node.ports } satisfies EntityData,
    draggable: false,
    selectable: false,
  }))
  const edges: Edge[] = layout.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.from.port,
    targetHandle: edge.to.port,
    type: 'relation',
    data: { from: edge.from, to: edge.to } satisfies RelationData,
    selectable: false,
  }))

  return (
    <div ref={container} aria-hidden="true" style={{ height: width > 0 ? height : layout.height }}>
      {width > 0 ? (
        <ReactFlow
          key={layout.direction}
          className="decision-flow"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          viewport={viewport}
          minZoom={0.1}
          maxZoom={1}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        />
      ) : null}
    </div>
  )
}

function useWidth(ref: RefObject<HTMLDivElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry?.contentRect.width ?? 0)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

function EntityLabel({ item }: { item: BoardItem }) {
  const { t } = useUi()
  const fields = item.fields?.length ?? 0
  return (
    <span className="flex min-w-0 flex-col">
      <TruncatedText text={item.title} className="truncate text-sm font-semibold text-gray-900" />
      <span className="truncate text-xs text-gray-400">
        {item.id} · {t(fields === 1 ? 'entity.field.one' : 'entity.field.many', { count: fields })}
      </span>
    </span>
  )
}

function EntityNode({ data }: NodeProps) {
  const { item, ports } = data as EntityData
  return (
    <div
      style={{ width: PREVIEW_NODE_WIDTH, height: PREVIEW_NODE_HEIGHT }}
      className={`flex items-center rounded-xl border px-3 ${item.status === 'propuesto' ? proposedTone : confirmedTone}`}
    >
      <EntityLabel item={item} />
      {ports.map((port) => (
        <Handle
          key={port.id}
          id={port.id}
          type={port.kind}
          position={positions[port.side]}
          isConnectable={false}
          className="!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent"
          style={port.side === 'left' || port.side === 'right' ? { top: `${port.offset * 100}%` } : { left: `${port.offset * 100}%` }}
        />
      ))}
    </div>
  )
}

function RelationEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }: EdgeProps) {
  const { from, to } = data as RelationData
  const [path] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, borderRadius: 10, offset: 16 })
  return (
    <>
      <BaseEdge id={id} path={path} style={{ stroke: 'var(--diagram-edge)', strokeWidth: 1.25 }} />
      <EdgeLabelRenderer>
        <Cardinality end={from} />
        <Cardinality end={to} />
      </EdgeLabelRenderer>
    </>
  )
}

function Cardinality({ end }: { end: PreviewEnd }) {
  return (
    <span
      className="pointer-events-none absolute rounded bg-white px-1 font-mono text-[11px] leading-4 font-medium text-gray-500"
      style={{ transform: `translate(-50%, -50%) translate(${end.labelX}px, ${end.labelY}px)` }}
    >
      {end.label}
    </span>
  )
}

const nodeTypes = { entity: EntityNode }
const edgeTypes = { relation: RelationEdge }
