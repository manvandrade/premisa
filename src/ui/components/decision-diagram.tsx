import {
  BaseEdge,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  getStraightPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '@xyflow/react'
import { useMemo, useRef, useState } from 'react'
import type { BoardItem } from '@/lib/types'
import '@xyflow/react/dist/style.css'

const exportButton =
  'cursor-pointer rounded-lg border border-[#e4e4e1] bg-white px-2.5 py-1 text-sm text-[#1a1a1a] hover:bg-[#fafaf8]'

const edgeStyle = { stroke: '#c8c8c4', strokeWidth: 1.25 }
const markerEnd = { type: MarkerType.ArrowClosed, color: '#b0b0ae', width: 16, height: 16 }
const labelStyle = { fill: '#8a8a88', fontSize: 12, fontWeight: 500 }
const labelBg = { fill: '#ffffff' }

export function DecisionDiagram({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const flows = flowNames(items)
  const [flow, setFlow] = useState<string | null>(null)
  const activeFlow = flow ?? flows[0] ?? null
  const openItemRef = useRef(onOpenItem)
  openItemRef.current = onOpenItem
  const graph = useMemo(() => {
    if (!activeFlow) return null
    const chain = items
      .filter((item) => item.flow === activeFlow)
      .sort((left, right) => (left.order ?? 0) - (right.order ?? 0) || left.id.localeCompare(right.id))
    return buildGraph(chain, activeFlow, (id) => openItemRef.current(id))
  }, [items, activeFlow])

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold text-[#1a1a1a]">Diagrama de decisión</h2>
          {flows.length > 0 ? (
            <div className="inline-flex rounded-lg bg-[#eceae6] p-1 text-sm">
              {flows.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`cursor-pointer rounded-md px-3 py-1 ${
                    activeFlow === name
                      ? 'bg-white font-medium text-[#1a1a1a] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                      : 'text-[#6f6f6d]'
                  }`}
                  onClick={() => setFlow(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {graph ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-[#8a8a88]">Exportar</span>
            <button type="button" className={exportButton} onClick={() => downloadText('decision.svg', graph.svg, 'image/svg+xml')}>
              SVG
            </button>
            <button type="button" className={exportButton} onClick={() => void downloadSvgPng('decision.png', graph.svg)}>
              PNG
            </button>
            <button type="button" className={exportButton} onClick={() => downloadText('decision.mmd', graph.mermaid, 'text/plain')}>
              Mermaid
            </button>
          </div>
        ) : null}
      </header>
      {graph ? (
        <div className="overflow-hidden" style={{ height: graph.height }}>
          <FlowCanvas
            key={graph.nodes.map((node) => `${node.id}:${String(node.data.label ?? '')}:${String(node.data.question ?? '')}`).join('|')}
            nodes={graph.nodes}
            edges={graph.edges}
          />
        </div>
      ) : (
        <p className="text-sm text-[#8a8a88]">Todavía no hay reglas con flujo y orden.</p>
      )}
      <p className="mt-4 text-xs text-[#8a8a88]">Se dibuja desde los metadatos de cada regla. Clic en un nodo para abrir su ficha.</p>
    </>
  )
}

function TriggerNode({ data }: NodeProps) {
  const label = String(data.label ?? '')
  return (
    <div className="flex w-[360px] justify-center">
      <div className="rounded-full border border-[#e4e4e1] bg-white px-4 py-2 text-sm text-[#1a1a1a]">{label}</div>
      <Handle type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </div>
  )
}

function DecisionNode({ data }: NodeProps) {
  const id = String(data.id ?? '')
  const question = String(data.question ?? '')
  const onOpen = data.onOpen as (id: string) => void
  return (
    <button
      type="button"
      className="pointer-events-auto! w-[360px] cursor-pointer rounded-xl border border-[#e4e4e1] bg-white px-4 py-3 text-left"
      onClick={() => onOpen(id)}
    >
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <span className="flex items-center gap-2 text-xs text-[#8a8a88]">
        <span className="rounded bg-[#f3f3f1] px-1.5 py-0.5 font-medium text-[#5c5c5a]">{id}</span>
        Decisión
      </span>
      <span className="mt-1.5 block text-[15px] leading-5 font-medium text-[#1a1a1a]">{question}</span>
      <Handle id="yes" type="source" position={Position.Right} className="!size-1 !border-0 !bg-transparent" />
      <Handle id="no" type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </button>
  )
}

function OutcomeNode({ data }: NodeProps) {
  return (
    <div className="flex max-w-[250px] min-h-12 items-center rounded-xl border border-[#e7e7e4] bg-[#f6f6f4] px-4 py-2.5 text-sm leading-5 text-[#1a1a1a]">
      <Handle type="target" position={Position.Left} className="!size-1 !border-0 !bg-transparent" />
      {String(data.label ?? '')}
    </div>
  )
}

function ResultNode({ data }: NodeProps) {
  return (
    <div className="flex w-[360px] justify-center">
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <div className="rounded-full bg-[#1a1a1a] px-5 py-2.5 text-sm font-semibold text-white">{String(data.label ?? '')}</div>
    </div>
  )
}

const nodeTypes = {
  trigger: TriggerNode,
  decision: DecisionNode,
  outcome: OutcomeNode,
  result: ResultNode,
}

const edgeTypes = { axis: AxisEdge }

function AxisEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  style,
  label,
  labelStyle,
  labelShowBg,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  interactionWidth,
}: EdgeProps) {
  const horizontal = Math.abs(targetX - sourceX) >= Math.abs(targetY - sourceY)
  const [path, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX: horizontal ? targetX : sourceX,
    targetY: horizontal ? sourceY : targetY,
  })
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
      labelShowBg={labelShowBg}
      labelBgStyle={labelBgStyle}
      labelBgPadding={labelBgPadding}
      labelBgBorderRadius={labelBgBorderRadius}
      interactionWidth={interactionWidth}
    />
  )
}

function FlowCanvas({ nodes: initialNodes, edges }: { nodes: Node[]; edges: Edge[] }) {
  const [nodes, setNodes] = useState(initialNodes)

  function onNodesChange(changes: NodeChangeset<Node>) {
    setNodes((current) => {
      const next = alignOutcomes(changes.applyTo(current))
      return sameLayout(current, next) ? current : next
    })
  }

  return (
    <ReactFlow
      className="decision-flow"
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      defaultViewport={{ x: 4, y: 8, zoom: 1 }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnDrag={false}
      zoomOnScroll={false}
      zoomOnPinch={false}
      zoomOnDoubleClick={false}
      preventScrolling={false}
    />
  )
}

function alignOutcomes(nodes: Node[]): Node[] {
  let changed = false
  const next = nodes.map((node) => {
    if (node.type !== 'outcome') return node
    const decision = nodes.find((item) => item.id === node.id.slice(0, -4))
    const decisionHeight = decision?.measured?.height
    const outcomeHeight = node.measured?.height
    if (!decision || decisionHeight == null || outcomeHeight == null) return node
    const y = Math.round(decision.position.y + (decisionHeight - outcomeHeight) / 2)
    if (node.position.y === y) return node
    changed = true
    return { ...node, position: { x: node.position.x, y } }
  })
  return changed ? next : nodes
}

function sameLayout(left: Node[], right: Node[]): boolean {
  if (left.length !== right.length) return false
  return left.every((node, index) => {
    const other = right[index]
    return (
      node === other ||
      (node.id === other?.id &&
        node.position.x === other.position.x &&
        node.position.y === other.position.y &&
        node.measured?.width === other.measured?.width &&
        node.measured?.height === other.measured?.height)
    )
  })
}

function buildGraph(items: BoardItem[], flow: string, onOpen: (id: string) => void) {
  const row = 168
  const firstY = 72
  const nodes: Node[] = [
    {
      id: 'start',
      type: 'trigger',
      position: { x: 0, y: 0 },
      data: { label: flowTrigger(flow) },
      draggable: false,
    },
  ]
  const edges: Edge[] = []
  items.forEach((item, index) => {
    const y = firstY + index * row
    nodes.push({
      id: item.id,
      type: 'decision',
      position: { x: 0, y },
      data: { id: item.id, question: asQuestion(item.when ?? item.title), onOpen },
      draggable: false,
      className: 'pointer-events-auto',
    })
    nodes.push({
      id: `${item.id}-yes`,
      type: 'outcome',
      position: { x: 470, y: y + 18 },
      data: { label: item.then ?? '' },
      draggable: false,
    })
    const next = items[index + 1]?.id ?? 'end'
    if (index === 0) {
      edges.push(edge('start-link', 'start', item.id))
    }
    edges.push(edge(`${item.id}-yes-link`, item.id, `${item.id}-yes`, 'Sí', 'yes'))
    edges.push(edge(`${item.id}-no-link`, item.id, next, 'No', 'no'))
  })
  const endY = firstY + items.length * row
  nodes.push({
    id: 'end',
    type: 'result',
    position: { x: 0, y: endY },
    data: { label: flowSuccess(flow) },
    draggable: false,
  })
  return {
    nodes,
    edges,
    height: endY + 72,
    svg: decisionSvg(items, flow),
    mermaid: decisionMermaid(items, flow),
  }
}

function edge(id: string, source: string, target: string, label?: string, sourceHandle?: string) {
  return {
    id,
    source,
    target,
    sourceHandle,
    label,
    type: 'axis',
    style: edgeStyle,
    markerEnd,
    labelStyle,
    labelBgStyle: labelBg,
    labelBgPadding: [6, 2] as [number, number],
    labelBgBorderRadius: 4,
  }
}

function flowNames(items: BoardItem[]): string[] {
  const firstId = new Map<string, string>()
  for (const item of items) {
    if (!item.flow) continue
    const current = firstId.get(item.flow)
    if (!current || item.id.localeCompare(current) < 0) firstId.set(item.flow, item.id)
  }
  return [...firstId.entries()].sort((left, right) => left[1].localeCompare(right[1])).map(([name]) => name)
}

function flowTrigger(flow: string): string {
  if (flow === 'reserva') return 'El socio pide reservar una clase'
  if (flow === 'cancelación') return 'El socio cancela una clase'
  return `Inicio de ${flow}`
}

function flowSuccess(flow: string): string {
  if (flow === 'reserva') return 'Crear la reserva como confirmada'
  if (flow === 'cancelación') return 'Registrar la cancelación'
  return 'Continuar'
}

function asQuestion(value: string): string {
  if (value.startsWith('¿')) return value
  const text = value.endsWith('.') ? value.slice(0, -1) : value
  return `¿${text.charAt(0).toLocaleUpperCase('es')}${text.slice(1)}?`
}

function decisionMermaid(items: BoardItem[], flow: string): string {
  const lines = ['flowchart TD', `  start(["${escapeMermaid(flowTrigger(flow))}"])`]
  items.forEach((item, index) => {
    const next = items[index + 1]?.id ?? 'done'
    lines.push(`  ${item.id}["${item.id} ${escapeMermaid(asQuestion(item.when ?? item.title))}"]`)
    lines.push(`  ${item.id}yes["${escapeMermaid(item.then ?? '')}"]`)
    if (index === 0) lines.push(`  start --> ${item.id}`)
    lines.push(`  ${item.id} -->|Sí| ${item.id}yes`)
    lines.push(`  ${item.id} -->|No| ${next}`)
  })
  lines.push(`  done(["${escapeMermaid(flowSuccess(flow))}"])`)
  return lines.join('\n')
}

function decisionSvg(items: BoardItem[], flow: string): string {
  const width = 760
  const row = 150
  const top = 28
  const parts = [
    pill(180, top, 400, 36, flowTrigger(flow), '#ffffff', '#1a1a1a', '#e4e4e1'),
    arrow(380, top + 36, 380, top + 64),
  ]
  items.forEach((item, index) => {
    const y = top + 72 + index * row
    parts.push(box(40, y, 340, 78, item.id, asQuestion(item.when ?? item.title)))
    parts.push(box(470, y + 16, 250, 48, '', item.then ?? '', true))
    parts.push(`<text x="430" y="${y + 44}" font-size="12" fill="#8a8a88">Sí</text>`)
    parts.push(arrow(380, y + 40, 470, y + 40))
    parts.push(`<text x="392" y="${y + 108}" font-size="12" fill="#8a8a88">No</text>`)
    parts.push(arrow(210, y + 78, 210, y + row))
  })
  const endY = top + 72 + items.length * row
  parts.push(pill(90, endY, 240, 40, flowSuccess(flow), '#1a1a1a', '#ffffff', '#1a1a1a'))
  const height = endY + 64
  const marker = '<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#b0b0ae"/></marker></defs>'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${marker}${parts.join('')}</svg>`
}

function pill(x: number, y: number, width: number, height: number, text: string, fill: string, color: string, stroke: string): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${fill}" stroke="${stroke}"/><text x="${x + width / 2}" y="${y + height / 2 + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="${color}">${escapeXml(text)}</text>`
}

function box(x: number, y: number, width: number, height: number, id: string, text: string, plain = false): string {
  const title = id
    ? `<text x="${x + 16}" y="${y + 24}" font-size="11" fill="#8a8a88">${escapeXml(id)}  Decisión</text><text x="${x + 16}" y="${y + 50}" font-size="14" font-weight="600" fill="#1a1a1a">${escapeXml(text)}</text>`
    : `<text x="${x + 16}" y="${y + height / 2 + 5}" font-size="13" fill="#1a1a1a">${escapeXml(text)}</text>`
  const fill = plain ? '#f6f6f4' : '#ffffff'
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${fill}" stroke="#e4e4e1"/>${title}`
}

function arrow(x1: number, y1: number, x2: number, y2: number): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#c8c8c4" stroke-width="1.25" marker-end="url(#arrow)"/>`
}

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function escapeMermaid(value: string): string {
  return value.replaceAll('"', "'")
}

function downloadText(filename: string, text: string, type: string) {
  downloadBlob(filename, new Blob([text], { type }))
}

async function downloadSvgPng(filename: string, svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('svg'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = image.width * 2
    canvas.height = image.height * 2
    const context = canvas.getContext('2d')
    if (!context) return
    context.scale(2, 2)
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, image.width, image.height)
    context.drawImage(image, 0, 0)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (png) downloadBlob(filename, png)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
