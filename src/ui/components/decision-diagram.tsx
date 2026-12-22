import { Button } from '@/components/ui/button'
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
import { Segmented } from '@/components/controls'
import { IdPill } from '@/components/item-badges'
import { diagramPalette, type DiagramPalette } from '@/lib/theme'
import { uiT, type SupportedLanguage } from '@/i18n'
import { useUi } from '@/lib/language'
import '@xyflow/react/dist/style.css'


/** Same look as a proposed entity: dashed slate outline, soft fill and a «Propuesto» tag. */
const decisionTone = (proposed: boolean) =>
  proposed ? 'border-dashed border-status-proposed-border bg-status-proposed-soft hover:border-slate-500' : 'border-gray-200 bg-white hover:border-gray-300'

function ProposedTag() {
  const { t } = useUi()
  return <span className="ml-auto rounded bg-status-proposed-soft px-1.5 py-0.5 text-xs font-medium text-status-proposed-text">{t('diagram.proposed')}</span>
}

const edgeStyle = { stroke: 'var(--diagram-edge)', strokeWidth: 1.25 }
// Decision column, gap and outcome column at zoom 1, plus the canvas offset.
const DIAGRAM_WIDTH = 470 + 250 + 12
const markerEnd = { type: MarkerType.ArrowClosed, color: 'var(--diagram-label)', width: 16, height: 16 }
const labelStyle = { fill: 'var(--diagram-label)', fontSize: 12, fontWeight: 500 }
const labelBg = { fill: 'var(--diagram-surface)' }

export function DecisionDiagram({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const { t, lang } = useUi()
  const flows = flowNames(items)
  const [flow, setFlow] = useState<string | null>(null)
  const activeFlow = flow ?? flows[0] ?? null
  const openItemRef = useRef(onOpenItem)
  openItemRef.current = onOpenItem
  const chain = useMemo(
    () =>
      activeFlow
        ? items
            .filter((item) => item.flow === activeFlow)
            .sort((left, right) => (left.order ?? 0) - (right.order ?? 0) || left.id.localeCompare(right.id))
        : [],
    [items, activeFlow],
  )
  const graph = useMemo(
    () => (activeFlow ? buildGraph(chain, activeFlow, (id) => openItemRef.current(id), lang) : null),
    [chain, activeFlow, lang],
  )

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold text-gray-900">{t('diagram.decision')}</h2>
          {flows.length > 0 ? (
            <Segmented label={t('diagram.flow')} value={activeFlow ?? ''} options={flows.map((name) => ({ value: name, label: name }))} onChange={setFlow} />
          ) : null}
        </div>
        {graph ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">{t('diagram.export')}</span>
            <Button variant="outline" size="xs" onClick={() => downloadText('decision.svg', graph.svg, 'image/svg+xml')}>
              SVG
            </Button>
            <Button variant="outline" size="xs" onClick={() => void downloadSvgPng('decision.png', graph.svg)}>
              PNG
            </Button>
            <Button variant="outline" size="xs" onClick={() => downloadText('decision.mmd', graph.mermaid, 'text/plain')}>
              Mermaid
            </Button>
          </div>
        ) : null}
      </header>
      {graph && activeFlow ? (
        <div className="@container">
          {/* Narrow cards read the same flow as a vertical list instead of a clipped canvas. */}
          <DecisionList items={chain} flow={activeFlow} onOpen={onOpenItem} />
          <div className="mx-auto hidden overflow-hidden @3xl:block" style={{ height: graph.height, width: DIAGRAM_WIDTH }}>
          <FlowCanvas
            key={graph.nodes.map((node) => `${node.id}:${String(node.data.label ?? '')}:${String(node.data.question ?? '')}:${node.data.proposed === true}`).join('|')}
            nodes={graph.nodes}
            edges={graph.edges}
          />
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-400">{t('diagram.noFlow')}</p>
      )}
      <p className="mt-4 text-xs text-gray-400">{t('diagram.hint')}</p>
    </>
  )
}

function DecisionList({ items, flow, onOpen }: { items: BoardItem[]; flow: string; onOpen: (id: string) => void }) {
  const { t, lang } = useUi()
  const connector = (label?: string) => (
    <div className="flex items-center gap-2 py-1.5 pl-5 text-xs text-gray-400" aria-hidden="true">
      <span className="h-5 w-px bg-gray-300" />
      {label ? <span>{label}</span> : null}
    </div>
  )
  return (
    <ol className="@3xl:hidden" aria-label={t('diagram.flowSteps', { flow })}>
      <li>
        <span className="inline-block rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-900">{flowTrigger(flow, lang)}</span>
      </li>
      {items.map((item, index) => (
        <li key={item.id}>
          {connector(index === 0 ? undefined : t('diagram.no'))}
          <div className={`rounded-xl border ${decisionTone(item.status === 'propuesto')}`}>
            <Button
              variant="surface"
              size="auto"
              className={`block w-full rounded-none rounded-t-xl px-3 py-2.5 ${item.status === 'propuesto' ? 'hover:bg-transparent' : 'hover:bg-gray-50'}`}
              onClick={() => onOpen(item.id)}
            >
              <span className="flex items-center gap-2 text-xs text-gray-400">
                <IdPill id={item.id} />
                {t('diagram.step', { n: index + 1 })}
                {item.status === 'propuesto' ? <ProposedTag /> : null}
              </span>
              <span className="mt-1.5 block text-sm leading-5 font-medium text-gray-900">{asQuestion(item.when ?? item.title, lang)}</span>
            </Button>
            <div className="flex items-start gap-2 border-t border-gray-100 bg-gray-100 px-3 py-2 text-sm leading-5 text-gray-900">
              <span className="shrink-0 font-medium text-gray-500">{t('diagram.yesArrow')}</span>
              <span className="min-w-0">{item.then ?? ''}</span>
            </div>
          </div>
        </li>
      ))}
      <li>
        {connector(items.length > 0 ? t('diagram.no') : undefined)}
        <span className="inline-block rounded-full bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white">{flowSuccess(flow, lang)}</span>
      </li>
    </ol>
  )
}

function TriggerNode({ data }: NodeProps) {
  const label = String(data.label ?? '')
  return (
    <div className="flex w-[360px] justify-center">
      <div className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-900">{label}</div>
      <Handle type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </div>
  )
}

function DecisionNode({ data }: NodeProps) {
  const { t } = useUi()
  const id = String(data.id ?? '')
  const question = String(data.question ?? '')
  const onOpen = data.onOpen as (id: string) => void
  const proposed = data.proposed === true
  return (
    <Button
      variant="surface"
      size="auto"
      className={`pointer-events-auto! block w-[360px] rounded-xl border px-4 py-3 transition-[border-color] duration-150 ${decisionTone(proposed)}`}
      onClick={() => onOpen(id)}
    >
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <span className="flex items-center gap-2 text-xs text-gray-400">
        <IdPill id={id} />
        {t('diagram.decisionNode')}
        {proposed ? <ProposedTag /> : null}
      </span>
      <span className="mt-1.5 block text-[15px] leading-5 font-medium text-gray-900">{question}</span>
      <Handle id="yes" type="source" position={Position.Right} className="!size-1 !border-0 !bg-transparent" />
      <Handle id="no" type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </Button>
  )
}

function OutcomeNode({ data }: NodeProps) {
  return (
    <div className="flex max-w-[250px] min-h-12 items-center rounded-xl border border-gray-200 bg-gray-100 px-4 py-2.5 text-sm leading-5 text-gray-900">
      <Handle type="target" position={Position.Left} className="!size-1 !border-0 !bg-transparent" />
      {String(data.label ?? '')}
    </div>
  )
}

function ResultNode({ data }: NodeProps) {
  return (
    <div className="flex w-[360px] justify-center">
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <div className="rounded-full bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white">{String(data.label ?? '')}</div>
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

function buildGraph(items: BoardItem[], flow: string, onOpen: (id: string) => void, lang: SupportedLanguage) {
  const row = 168
  const firstY = 72
  const nodes: Node[] = [
    {
      id: 'start',
      type: 'trigger',
      position: { x: 0, y: 0 },
      data: { label: flowTrigger(flow, lang) },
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
      data: { id: item.id, question: asQuestion(item.when ?? item.title, lang), proposed: item.status === 'propuesto', onOpen },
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
    edges.push(edge(`${item.id}-yes-link`, item.id, `${item.id}-yes`, uiT(lang, 'diagram.yes'), 'yes'))
    edges.push(edge(`${item.id}-no-link`, item.id, next, uiT(lang, 'diagram.no'), 'no'))
  })
  const endY = firstY + items.length * row
  nodes.push({
    id: 'end',
    type: 'result',
    position: { x: 0, y: endY },
    data: { label: flowSuccess(flow, lang) },
    draggable: false,
  })
  return {
    nodes,
    edges,
    height: endY + 72,
    svg: decisionSvg(items, flow, lang),
    mermaid: decisionMermaid(items, flow, lang),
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

function flowTrigger(flow: string, lang: SupportedLanguage): string {
  if (flow === 'reserva') return uiT(lang, 'diagram.trigger.reserva')
  if (flow === 'cancelación') return uiT(lang, 'diagram.trigger.cancel')
  return uiT(lang, 'diagram.trigger.other', { flow })
}

function flowSuccess(flow: string, lang: SupportedLanguage): string {
  if (flow === 'reserva') return uiT(lang, 'diagram.success.reserva')
  if (flow === 'cancelación') return uiT(lang, 'diagram.success.cancel')
  return uiT(lang, 'diagram.success.other')
}

function asQuestion(value: string, lang: SupportedLanguage): string {
  if (value.startsWith('¿') || (lang === 'en' && value.endsWith('?'))) return value
  const text = value.endsWith('.') ? value.slice(0, -1) : value
  const titled = `${text.charAt(0).toLocaleUpperCase(lang)}${text.slice(1)}`
  return lang === 'en' ? `${titled}?` : `¿${titled}?`
}

function decisionMermaid(items: BoardItem[], flow: string, lang: SupportedLanguage): string {
  const lines = ['flowchart TD', `  start(["${escapeMermaid(flowTrigger(flow, lang))}"])`]
  items.forEach((item, index) => {
    const next = items[index + 1]?.id ?? 'done'
    lines.push(`  ${item.id}["${item.id} ${escapeMermaid(asQuestion(item.when ?? item.title, lang))}"]`)
    lines.push(`  ${item.id}yes["${escapeMermaid(item.then ?? '')}"]`)
    if (index === 0) lines.push(`  start --> ${item.id}`)
    lines.push(`  ${item.id} -->|${uiT(lang, 'diagram.yes')}| ${item.id}yes`)
    lines.push(`  ${item.id} -->|${uiT(lang, 'diagram.no')}| ${next}`)
  })
  lines.push(`  done(["${escapeMermaid(flowSuccess(flow, lang))}"])`)
  return lines.join('\n')
}

function decisionSvg(items: BoardItem[], flow: string, lang: SupportedLanguage): string {
  const width = 760
  const row = 150
  const top = 28
  const c = diagramPalette()
  const parts = [
    pill(180, top, 400, 36, flowTrigger(flow, lang), c.surface, c.text, c.border),
    arrow(c, 380, top + 36, 380, top + 64),
  ]
  items.forEach((item, index) => {
    const y = top + 72 + index * row
    parts.push(box(c, 40, y, 340, 78, item.id, asQuestion(item.when ?? item.title, lang), { proposed: item.status === 'propuesto', lang }))
    parts.push(box(c, 470, y + 16, 250, 48, '', item.then ?? '', { plain: true, lang }))
    parts.push(`<text x="430" y="${y + 44}" font-size="12" fill="${c.label}">${uiT(lang, 'diagram.yes')}</text>`)
    parts.push(arrow(c, 380, y + 40, 470, y + 40))
    parts.push(`<text x="392" y="${y + 108}" font-size="12" fill="${c.label}">${uiT(lang, 'diagram.no')}</text>`)
    parts.push(arrow(c, 210, y + 78, 210, y + row))
  })
  const endY = top + 72 + items.length * row
  parts.push(pill(90, endY, 240, 40, flowSuccess(flow, lang), c.text, c.surface, c.text))
  const height = endY + 64
  const marker = `<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="${c.label}"/></marker></defs>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${marker}${parts.join('')}</svg>`
}

function pill(x: number, y: number, width: number, height: number, text: string, fill: string, color: string, stroke: string): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${fill}" stroke="${stroke}"/><text x="${x + width / 2}" y="${y + height / 2 + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="${color}">${escapeXml(text)}</text>`
}

function box(
  c: DiagramPalette,
  x: number,
  y: number,
  width: number,
  height: number,
  id: string,
  text: string,
  { plain = false, proposed = false, lang }: { plain?: boolean; proposed?: boolean; lang: SupportedLanguage } = { lang: 'en' },
): string {
  const title = id
    ? `<text x="${x + 16}" y="${y + 24}" font-size="11" fill="${c.label}">${escapeXml(id)}  ${uiT(lang, 'diagram.decisionNode')}${proposed ? ` · ${uiT(lang, 'diagram.proposed')}` : ''}</text><text x="${x + 16}" y="${y + 50}" font-size="14" font-weight="600" fill="${c.text}">${escapeXml(text)}</text>`
    : `<text x="${x + 16}" y="${y + height / 2 + 5}" font-size="13" fill="${c.text}">${escapeXml(text)}</text>`
  // Proposed decisions look like proposed entities: dashed outline and soft fill.
  const fill = proposed ? c.proposedFill : plain ? c.fill : c.surface
  const stroke = proposed ? c.proposedBorder : c.border
  const dash = proposed ? ' stroke-dasharray="4 3"' : ''
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${fill}" stroke="${stroke}"${dash}/>${title}`
}

function arrow(c: DiagramPalette, x1: number, y1: number, x2: number, y2: number): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c.edge}" stroke-width="1.25" marker-end="url(#arrow)"/>`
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
    context.fillStyle = diagramPalette().surface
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
