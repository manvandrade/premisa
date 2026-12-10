import { ArrowUpRight, Check, Copy, X } from 'lucide-react'
import { DecisionDiagram } from '@/components/decision-diagram'
import { Fragment, useState } from 'react'
import { cardinalityLabel, relativeTime } from '@/lib/format'
import type { BoardData, BoardItem, ItemType, RejectedItem } from '@/lib/types'

const typeTitle: Record<ItemType, string> = {
  BR: 'Reglas de negocio',
  AR: 'Arquitectura',
  DT: 'Estructuras de datos',
  HR: 'Reglas de calidad',
}

const typeSingular: Record<ItemType, string> = {
  BR: 'Regla de negocio',
  AR: 'Arquitectura',
  DT: 'Estructura de datos',
  HR: 'Regla de calidad',
}

const momentTitle: Record<string, string> = {
  commit: 'Commit',
  tarea: 'Tarea',
  merge: 'Merge',
}

const momentHint: Record<string, string> = {
  commit: 'Antes de cada commit',
  tarea: 'Antes de dar una tarea por terminada',
  merge: 'Antes de cada merge',
}

const card = 'rounded-xl border border-[#e7e7e4] bg-white'
const outlineButton =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e4e4e1] bg-white px-3 py-2 text-sm font-medium text-[#1a1a1a] hover:bg-stone-50'
const exportButton =
  'cursor-pointer rounded-lg border border-[#e4e4e1] bg-white px-2.5 py-1 text-sm text-[#1a1a1a] hover:bg-[#fafaf8]'
const primaryButton = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1a1a1a] px-3 py-2 text-sm font-medium text-white disabled:opacity-60'

export function ReviewScreen({
  data,
  selectedId,
  pendingId,
  confirmError,
  onSelect,
  onOpenItem,
  onConfirm,
  onDiscard,
}: {
  data: BoardData
  selectedId: string | null
  pendingId: string | null
  confirmError: string | null
  onSelect: (id: string) => void
  onOpenItem: (id: string) => void
  onConfirm: (id: string) => void
  onDiscard: (id: string) => void
}) {
  const rows = attention(data)
  const [filter, setFilter] = useState<'all' | 'propuesto' | 'error'>('all')
  const visible = rows.filter((row) => filter === 'all' || row.tone === filter)
  const selected = visible.find((row) => row.id === selectedId) ?? visible[0] ?? null
  const proposed = rows.filter((row) => row.tone === 'propuesto').length
  const errors = rows.filter((row) => row.tone === 'error').length

  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight">Revisión</h1>
      <p className="mt-1 max-w-xl text-sm text-[#6f6f6d]">
        Todo lo que llega del agente o de un archivo nuevo entra como propuesto. Solo lo que confirmes se exporta.
      </p>
      {confirmError ? <p className="mt-3 text-sm text-[#991b1b]">{confirmError}</p> : null}
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div>
          <div className="mb-3 flex flex-wrap gap-2">
            <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>{`Todos ${rows.length}`}</FilterChip>
            <FilterChip active={filter === 'propuesto'} onClick={() => setFilter('propuesto')}>{`Propuestos ${proposed}`}</FilterChip>
            <FilterChip active={filter === 'error'} onClick={() => setFilter('error')}>{`Con error ${errors}`}</FilterChip>
          </div>
          <ul className="space-y-2">
            {visible.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className={`w-full cursor-pointer rounded-xl border bg-white px-3 py-3 text-left ${
                    selected?.id === row.id ? 'border-[#1a1a1a]' : 'border-[#e7e7e4] hover:bg-[#fafaf8]'
                  }`}
                  onClick={() => onSelect(row.id)}
                >
                  <span className="flex items-center gap-2">
                    <IdPill id={row.id} />
                    <span className="min-w-0 flex-1 font-semibold text-[#1a1a1a]">{row.title}</span>
                    <StatusTag tone={row.tone} />
                  </span>
                  <span className="mt-1.5 block text-xs leading-4 text-[#8a8a88]">{row.meta}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[#8a8a88]">Detectados en .context/items/{detectedWhen(rows)}</p>
        </div>
        {selected ? (
          <ReviewDetail
            data={data}
            row={selected}
            pendingId={pendingId}
            onOpenItem={onOpenItem}
            onConfirm={onConfirm}
            onDiscard={onDiscard}
          />
        ) : (
          <p className={`${card} p-6 text-sm text-[#6f6f6d]`}>No hay ítems en este filtro.</p>
        )}
      </div>
    </div>
  )
}

function ReviewDetail({
  data,
  row,
  pendingId,
  onOpenItem,
  onConfirm,
  onDiscard,
}: {
  data: BoardData
  row: AttentionRow
  pendingId: string | null
  onOpenItem: (id: string) => void
  onConfirm: (id: string) => void
  onDiscard: (id: string) => void
}) {
  const item = row.item
  const busy = pendingId === row.id
  const refs = item ? referenceIds(item) : []
  const missing = item ? missingRefs(data, item) : []
  const referenceLabel =
    refs.length === 0
      ? 'Las referencias existen'
      : missing.length === 0
        ? `Referencias a ${joinSpanish(refs)} existen`
        : `Falta ${joinSpanish(missing)}`
  return (
    <article className={`${card} min-w-0 p-5`}>
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-[#6f6f6d]">
            <IdPill id={row.id} />
            {row.kind}
            <StatusTag tone={row.tone} />
          </p>
          {item ? (
            <div className="flex gap-2">
              <button type="button" className={outlineButton} disabled={busy} onClick={() => onDiscard(item.id)}>
                Descartar
              </button>
              <button type="button" className={outlineButton} onClick={() => onOpenItem(item.id)}>
                Editar
              </button>
              <button type="button" className={primaryButton} disabled={busy} onClick={() => onConfirm(item.id)}>
                <Check size={15} />
                {busy ? 'Confirmando…' : 'Confirmar'}
              </button>
            </div>
          ) : null}
        </div>
        <h2 className="mt-3 text-[28px] font-semibold tracking-tight text-[#1a1a1a]">{row.title}</h2>
      </header>

      {row.tone === 'error' ? (
        <p className="mt-4 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
          {row.message} · línea {row.line}
        </p>
      ) : item ? (
        <>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-[#f6f6f4] px-3 py-2.5 text-sm text-[#3f7a32]">
            <li className="inline-flex items-center gap-1.5"><Check size={14} /> Formato válido</li>
            <li className="inline-flex items-center gap-1.5">
              {duplicateTitle(data, item) ? <X size={14} className="text-[#b42318]" /> : <Check size={14} />}
              {duplicateTitle(data, item) ? 'Hay un duplicado parecido' : 'Sin duplicados parecidos'}
            </li>
            <li className="inline-flex items-center gap-1.5">
              {missing.length === 0 ? <Check size={14} /> : <X size={14} className="text-[#b42318]" />}
              {referenceLabel}
            </li>
          </ul>
          {item.fields ? <FieldTable item={item} /> : null}
          {item.when ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#e7e7e4] p-3">
                <p className="text-xs text-[#8a8a88]">Si</p>
                <p className="mt-1 font-medium">{item.when}</p>
              </div>
              <div className="rounded-lg border border-[#e7e7e4] p-3">
                <p className="text-xs text-[#8a8a88]">Entonces</p>
                <p className="mt-1 font-medium">{item.then}</p>
              </div>
            </div>
          ) : null}
          {item.relations && item.relations.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[#8a8a88]">Relaciones</span>
              {item.relations.map((relation) => (
                <span key={relation.target} className="rounded-lg border border-[#e4e4e1] px-2.5 py-1 text-[#1a1a1a]">
                  {titleOf(data, relation.target)} {cardinalityLabel(relation.cardinality)} {item.title}
                </span>
              ))}
            </div>
          ) : null}
          <SourceBlock item={item} />
        </>
      ) : null}
    </article>
  )
}

export function TypeScreen({ data, type, onOpenItem }: { data: BoardData; type: ItemType; onOpenItem: (id: string) => void }) {
  const items = data.items.filter((item) => item.type === type)
  const rejected = (data.rejected ?? []).filter((item) => item.type === type)
  const confirmed = items.filter((item) => item.status === 'confirmado').length
  const proposed = items.filter((item) => item.status === 'propuesto').length
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{typeTitle[type]}</h1>
          <p className="mt-1 text-sm text-[#6f6f6d]">{typeIntro(type, items.length + rejected.length, confirmed, proposed, rejected.length)}</p>
        </div>
      </div>
      <div className="mt-5 space-y-4">
        {type === 'BR' ? <BusinessView items={items} onOpenItem={onOpenItem} /> : null}
        {type === 'AR' ? <ArchitectureView data={data} items={items} onOpenItem={onOpenItem} /> : null}
        {type === 'DT' ? <EntityView items={items} onOpenItem={onOpenItem} /> : null}
        {type === 'HR' ? <QualityView items={items} rejected={rejected} onOpenItem={onOpenItem} /> : null}
      </div>
    </div>
  )
}

function BusinessView({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | 'confirmado' | 'propuesto'>('all')
  const rows = items
    .filter((item) => filter === 'all' || item.status === filter)
    .sort((left, right) => left.id.localeCompare(right.id))

  return (
    <>
      <section className={`${card} p-4`}>
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Tabla de decisión</h2>
          <div className="flex gap-2">
            <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>{`Todas ${items.length}`}</FilterChip>
            <FilterChip active={filter === 'confirmado'} onClick={() => setFilter('confirmado')}>{`Confirmadas ${items.filter((item) => item.status === 'confirmado').length}`}</FilterChip>
            <FilterChip active={filter === 'propuesto'} onClick={() => setFilter('propuesto')}>{`Propuestas ${items.filter((item) => item.status === 'propuesto').length}`}</FilterChip>
          </div>
        </header>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-[#8a8a88]">
            <tr>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Si</th>
              <th className="pb-2 font-medium">Entonces</th>
              <th className="pb-2 font-medium">Flujo</th>
              <th className="pb-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id} className="cursor-pointer border-t border-[#f2f2f0]" onClick={() => onOpenItem(item.id)}>
                <td className="py-3 pr-3"><IdPill id={item.id} /></td>
                <td className="py-3 pr-3">{item.when}</td>
                <td className="py-3 pr-3">{item.then}</td>
                <td className="py-3 pr-3 text-[#6f6f6d]">{item.flow ? `${item.flow} · ${item.order ?? ''}` : '—'}</td>
                <td className="py-3"><ItemStatus item={item} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className={`${card} p-4`}>
        <DecisionDiagram items={items} onOpenItem={onOpenItem} />
      </section>
    </>
  )
}

function ArchitectureView({ data, items, onOpenItem }: { data: BoardData; items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const patterns = items.filter((item) => item.kind === 'patron' || item.stance)
  return (
    <>
      <section className={`${card} p-4`}>
        <h2 className="font-semibold">Capas <span className="font-normal text-[#8a8a88]">layers: [{data.layers.join(', ')}]</span></h2>
        <ol className="mt-4 space-y-3">
          {data.layers.map((layer, index) => (
            <li key={layer}>
              {index > 0 ? <p className="pb-3 text-center text-[#b0b0ae]">↓</p> : null}
              <div className="rounded-xl border border-[#e7e7e4] p-4">
                <p className="text-xs text-[#8a8a88]">Capa {index + 1}</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <p className="text-lg font-semibold">{layer}</p>
                  {items
                    .filter((item) => item.layer === layer)
                    .map((item) => (
                      <button key={item.id} type="button" className="cursor-pointer rounded-lg border border-[#e4e4e1] px-3 py-2 text-left text-sm" onClick={() => onOpenItem(item.id)}>
                        <IdPill id={item.id} /> <span className="ml-2">{item.title}</span>
                      </button>
                    ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className={`${card} p-4`}>
        <h2 className="mb-3 font-semibold">Patrones</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-[#8a8a88]">
            <tr>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Postura</th>
              <th className="pb-2 font-medium">Patrón</th>
              <th className="pb-2 font-medium">Por qué</th>
              <th className="pb-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {patterns.map((item) => (
              <tr key={item.id} className="cursor-pointer border-t border-[#f2f2f0]" onClick={() => onOpenItem(item.id)}>
                <td className="py-3"><IdPill id={item.id} /></td>
                <td className="py-3">{item.stance === 'evitar' ? <span className="text-[#9f1239]">Evitar</span> : <span className="text-[#3f6212]">Usar</span>}</td>
                <td className="py-3">{item.title}</td>
                <td className="py-3 text-[#6f6f6d]">{item.body || '—'}</td>
                <td className="py-3"><ItemStatus item={item} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

function EntityView({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const nodes = entityNodes(items)
  const [selectedId, setSelectedId] = useState(
    items.find((item) => item.status === 'confirmado' && item.fields?.some((field) => field.rule))?.id ?? items[0]?.id ?? '',
  )
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  return (
    <>
      <section className={`${card} p-4`}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-[#1a1a1a]">Entidades y relaciones</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-[#8a8a88]">Exportar</span>
            <button type="button" className={exportButton} onClick={() => downloadText('entidades.svg', entitySvg(items), 'image/svg+xml')}>
              SVG
            </button>
            <button type="button" className={exportButton} onClick={() => void downloadSvgPng('entidades.png', entitySvg(items))}>
              PNG
            </button>
            <button type="button" className={exportButton} onClick={() => downloadText('entidades.mmd', entityMermaid(items), 'text/plain')}>
              Mermaid
            </button>
          </div>
        </header>
        <div className="flex items-stretch gap-3">
          {nodes.map((node) => {
            const proposed = node.item.status === 'propuesto'
            return (
              <Fragment key={node.item.id}>
                {node.link ? <span className="self-center text-sm text-[#8a8a88]">{node.link}</span> : null}
                <button
                  type="button"
                  className={`min-w-0 flex-1 cursor-pointer rounded-xl border p-3 text-left ${
                    proposed ? 'border-dashed border-[#d4a04a] bg-[#fff8e8]' : 'border-[#e4e4e1] bg-white'
                  }`}
                  onClick={() => setSelectedId(node.item.id)}
                >
                  <span className="flex items-center gap-2">
                    <IdPill id={node.item.id} />
                    <span className="font-semibold text-[#1a1a1a]">{node.item.title}</span>
                    {proposed ? <span className="ml-auto"><StatusTag tone="propuesto" /></span> : null}
                  </span>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {(node.item.fields ?? []).map((field) => (
                      <li key={field.name} className="flex justify-between gap-3">
                        <span className="text-[#1a1a1a]">{field.name}</span>
                        <span className="text-[#8a8a88]">{field.type}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              </Fragment>
            )
          })}
        </div>
      </section>
      {selected ? (
        <section className={`${card} p-4`}>
          <header className="mb-3 flex items-center justify-between gap-3">
            <p className="flex items-center gap-2">
              <IdPill id={selected.id} />
              <span className="font-semibold">{selected.title}</span>
              <ItemStatus item={selected} />
            </p>
            <button type="button" className="cursor-pointer text-sm font-medium underline-offset-2 hover:underline" onClick={() => onOpenItem(selected.id)}>
              Abrir ficha
            </button>
          </header>
          <FieldTable item={selected} />
          <p className="mt-3 text-xs text-[#8a8a88]">Fuente: .context/{selected.source.replace('#L', ':')}</p>
        </section>
      ) : null}
    </>
  )
}

function QualityView({ items, rejected, onOpenItem }: { items: BoardItem[]; rejected: RejectedItem[]; onOpenItem: (id: string) => void }) {
  const moments = ['commit', 'tarea', 'merge']
  return (
    <>
      {rejected.map((item) => (
        <p key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]">
          <span>{item.id} {item.title} no se puede leer: en la línea {item.line}, when: {item.message}</span>
          <button type="button" className={outlineButton} onClick={() => onOpenItem(item.id)}>Abrir archivo</button>
        </p>
      ))}
      <section className={`${card} p-4`}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-[#1a1a1a]">Pipeline</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-[#8a8a88]">Exportar</span>
            <button type="button" className={exportButton} onClick={() => downloadText('pipeline.svg', pipelineSvg(items), 'image/svg+xml')}>
              SVG
            </button>
            <button type="button" className={exportButton} onClick={() => void downloadPipelinePng(items)}>
              PNG
            </button>
            <button type="button" className={exportButton} onClick={() => downloadText('pipeline.mmd', pipelineMermaid(items), 'text/plain')}>
              Mermaid
            </button>
          </div>
        </header>
        <div className="flex items-stretch gap-3">
          {moments.map((moment, index) => (
            <Fragment key={moment}>
              {index > 0 ? <span className="self-center text-lg text-[#b0b0ae]">→</span> : null}
              <div className="min-w-0 flex-1 rounded-xl bg-[#f4f4f2] p-3">
                <p className="font-semibold text-[#1a1a1a]">{momentTitle[moment]}</p>
                <p className="mt-0.5 text-xs text-[#8a8a88]">{momentHint[moment]}</p>
                <ul className="mt-3 space-y-2">
                  {items
                    .filter((item) => item.when === moment)
                    .map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="w-full cursor-pointer overflow-hidden rounded-lg border border-[#e6e6e3] bg-white text-left"
                          onClick={() => onOpenItem(item.id)}
                        >
                          <span className="block bg-[#f3f3f1] px-3 py-1.5 text-xs text-[#6f6f6d]">{item.id}</span>
                          <span className="block px-3 pt-2 text-sm font-semibold text-[#1a1a1a]">{item.title}</span>
                          <span className="block px-3 pt-1 pb-2.5 font-mono text-xs text-[#8a8a88]">{item.command}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            </Fragment>
          ))}
        </div>
      </section>
      <section className={`${card} p-4`}>
        <h2 className="mb-3 font-semibold">Comandos</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-[#8a8a88]">
            <tr>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Regla</th>
              <th className="pb-2 font-medium">Comando</th>
              <th className="pb-2 font-medium">Momento</th>
              <th className="pb-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="cursor-pointer border-t border-[#f2f2f0]" onClick={() => onOpenItem(item.id)}>
                <td className="py-3"><IdPill id={item.id} /></td>
                <td className="py-3">{item.title}</td>
                <td className="py-3 font-mono text-xs">{item.command}</td>
                <td className="py-3">{item.when ? momentTitle[item.when] : '—'}</td>
                <td className="py-3"><ItemStatus item={item} /></td>
              </tr>
            ))}
            {rejected.map((item) => (
              <tr key={item.id} className="border-t border-[#f2f2f0]">
                <td className="py-3"><IdPill id={item.id} /></td>
                <td className="py-3">{item.title}</td>
                <td className="py-3 font-mono text-xs">{item.command ?? '—'}</td>
                <td className="py-3">—</td>
                <td className="py-3"><StatusTag tone="error" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

function pipelineRows(items: BoardItem[]) {
  return ['commit', 'tarea', 'merge'].map((moment) => ({
    title: momentTitle[moment] ?? moment,
    hint: momentHint[moment] ?? '',
    rules: items.filter((item) => item.when === moment),
  }))
}

function pipelineMermaid(items: BoardItem[]): string {
  const nodes = pipelineRows(items).map((row) => {
    const body = row.rules.map((rule) => `${rule.id} ${rule.title}\\n${rule.command ?? ''}`).join('\\n')
    return `${row.title}["${row.title}\\n${row.hint}\\n${body}"]`
  })
  return `flowchart LR\n  ${nodes.join(' --> ')}`
}

function pipelineSvg(items: BoardItem[]): string {
  const rows = pipelineRows(items)
  const width = 300
  const height = 150
  const gap = 48
  const boxes = rows
    .map((row, index) => {
      const x = index * (width + gap)
      const rules = row.rules
        .map(
          (rule, ruleIndex) =>
            `<text x="${x + 16}" y="${78 + ruleIndex * 36}" font-size="12" fill="#6f6f6d">${escapeXml(rule.id)}</text><text x="${x + 16}" y="${96 + ruleIndex * 36}" font-size="14" font-weight="600" fill="#1a1a1a">${escapeXml(rule.title)}</text><text x="${x + 16}" y="${114 + ruleIndex * 36}" font-size="12" fill="#8a8a88">${escapeXml(rule.command ?? '')}</text>`,
        )
        .join('')
      const arrow =
        index < rows.length - 1
          ? `<text x="${x + width + 16}" y="84" font-size="18" fill="#b0b0ae">→</text>`
          : ''
      return `<rect x="${x}" y="8" width="${width}" height="${height}" rx="12" fill="#f4f4f2"/><text x="${x + 16}" y="36" font-size="16" font-weight="600" fill="#1a1a1a">${escapeXml(row.title)}</text><text x="${x + 16}" y="56" font-size="12" fill="#8a8a88">${escapeXml(row.hint)}</text>${rules}${arrow}`
    })
    .join('')
  const total = rows.length * width + (rows.length - 1) * gap
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height + 16}" viewBox="0 0 ${total} ${height + 16}">${boxes}</svg>`
}

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function downloadText(filename: string, text: string, type: string) {
  downloadBlob(filename, new Blob([text], { type }))
}

function entityMermaid(items: BoardItem[]): string {
  const nodes = entityNodes(items)
  const boxes = nodes.map((node) => {
    const fields = (node.item.fields ?? []).map((field) => `${field.name}: ${field.type}`).join('\\n')
    return `  ${node.item.id}["${node.item.id} ${node.item.title}\\n${fields}"]`
  })
  const edges = nodes.slice(1).map((node, index) => `  ${nodes[index]?.item.id} -->|${node.link ?? ''}| ${node.item.id}`)
  return ['flowchart LR', ...boxes, ...edges].join('\n')
}

function entitySvg(items: BoardItem[]): string {
  const nodes = entityNodes(items)
  const width = 240
  const gap = 56
  const height = 36 + Math.max(1, ...nodes.map((node) => node.item.fields?.length ?? 0)) * 22 + 24
  const boxes = nodes
    .map((node, index) => {
      const x = index * (width + gap)
      const proposed = node.item.status === 'propuesto'
      const fields = (node.item.fields ?? [])
        .map(
          (field, fieldIndex) =>
            `<text x="${x + 16}" y="${72 + fieldIndex * 22}" font-size="13" fill="#1a1a1a">${escapeXml(field.name)}</text><text x="${x + width - 16}" y="${72 + fieldIndex * 22}" font-size="13" fill="#8a8a88" text-anchor="end">${escapeXml(field.type)}</text>`,
        )
        .join('')
      const link =
        node.link && index > 0
          ? `<text x="${x - gap / 2}" y="${height / 2}" font-size="13" fill="#8a8a88" text-anchor="middle">${escapeXml(node.link)}</text>`
          : ''
      const stroke = proposed ? '#d4a04a' : '#e4e4e1'
      const fill = proposed ? '#fff8e8' : '#ffffff'
      const dash = proposed ? ' stroke-dasharray="4 3"' : ''
      return `${link}<rect x="${x}" y="8" width="${width}" height="${height - 16}" rx="12" fill="${fill}" stroke="${stroke}"${dash}/><text x="${x + 16}" y="36" font-size="12" fill="#6f6f6d">${escapeXml(node.item.id)}</text><text x="${x + 72}" y="36" font-size="14" font-weight="600" fill="#1a1a1a">${escapeXml(node.item.title)}</text>${fields}`
    })
    .join('')
  const total = nodes.length * width + Math.max(0, nodes.length - 1) * gap
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height}" viewBox="0 0 ${total} ${height}">${boxes}</svg>`
}

async function downloadPipelinePng(items: BoardItem[]) {
  await downloadSvgPng('pipeline.png', pipelineSvg(items))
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

export function ItemScreen({ data, id, onBack }: { data: BoardData; id: string; onBack: () => void }) {
  const item = data.items.find((entry) => entry.id === id)
  const rejected = (data.rejected ?? []).find((entry) => entry.id === id)
  const [copied, setCopied] = useState(false)
  if (!item && rejected) {
    return (
      <div>
        <button type="button" className="cursor-pointer text-sm text-[#6f6f6d] underline-offset-2 hover:underline" onClick={onBack}>Volver</button>
        <h1 className="mt-3 text-[28px] font-semibold">{rejected.title}</h1>
        <p className="mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
          {rejected.id} no se puede leer: en la línea {rejected.line}, {rejected.field}: {rejected.message}
        </p>
      </div>
    )
  }
  if (!item) return <p className="text-sm text-[#6f6f6d]">Ese ítem no está en el contexto.</p>
  return (
    <div>
      <button type="button" className="cursor-pointer text-sm text-[#6f6f6d]" onClick={onBack}>{typeTitle[item.type]}</button>
      <p className="mt-3 flex items-center gap-2 text-sm text-[#6f6f6d]">
        <IdPill id={item.id} />
        <ItemStatus item={item} />
      </p>
      <h1 className="mt-1 text-[28px] font-semibold tracking-tight">{item.title}</h1>
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {item.when ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={`${card} p-4`}><p className="text-xs text-[#8a8a88]">Si</p><p className="mt-1 text-lg font-medium">{item.when}</p></div>
              <div className={`${card} p-4`}><p className="text-xs text-[#8a8a88]">Entonces</p><p className="mt-1 text-lg font-medium">{item.then}</p></div>
            </div>
          ) : null}
          <section className={`${card} p-4 text-sm`}>
            <h2 className="mb-3 font-semibold">Detalles</h2>
            <Detail label="Flujo" value={item.flow ? `${item.flow}${item.order ? ` · paso ${item.order}` : ''}` : undefined} />
            <Detail label="Capa" value={item.layer} />
            <Detail label="Postura" value={item.stance === 'usar' ? 'Usar' : item.stance === 'evitar' ? 'Evitar' : undefined} />
            <Detail label="Comando" value={item.command} />
            <Detail label="Aplica a" value={item.appliesTo?.join(', ')} />
            <Detail label="Fuente" value={item.sourcePreview ? `.context/${item.sourcePreview.file}:${item.sourcePreview.focus}` : item.source} />
            <Detail label="Archivo" value={`.context/items/${item.id}.md`} />
          </section>
          {item.fields ? <section className={`${card} p-4`}><FieldTable item={item} /></section> : null}
          <section className={`${card} p-4`}>
            <header className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Archivo {item.id}.md</h2>
              <button
                type="button"
                className={outlineButton}
                onClick={() => {
                  void navigator.clipboard.writeText(item.document ?? '').then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1500)
                  })
                }}
              >
                <Copy size={14} />
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </header>
            <pre className="overflow-x-auto rounded-lg bg-[#f7f7f6] p-3 text-xs leading-5 text-[#1a1a1a]">{item.document}</pre>
            {item.body ? <p className="mt-3 text-sm">{item.body}</p> : null}
          </section>
        </div>
        <aside className={`${card} p-4`}>
          <h2 className="mb-2 text-sm font-semibold">Relacionados</h2>
          <ul className="space-y-2 text-sm">
            {(item.related ?? []).map((related) => (
              <li key={related}><IdPill id={related} /> <span className="ml-1">{titleOf(data, related)}</span></li>
            ))}
            {(item.relations ?? []).map((relation) => (
              <li key={relation.target}><IdPill id={relation.target} /> <span className="ml-1">{titleOf(data, relation.target)}</span></li>
            ))}
            {(item.related ?? []).length === 0 && (item.relations ?? []).length === 0 ? <li className="text-[#8a8a88]">Sin relacionados.</li> : null}
          </ul>
        </aside>
      </div>
    </div>
  )
}

export function GenerateScreen({ data }: { data: BoardData }) {
  const pending = [
    ...data.items.filter((item) => item.status === 'propuesto').map((item) => item.id),
    ...(data.rejected ?? []).map((item) => item.id),
  ]
  const preview = agentsPreview(data.items.filter((item) => item.status === 'confirmado'))
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight">Generar archivos</h1>
      <p className="mt-1 max-w-2xl text-sm text-[#6f6f6d]">
        Se exportan solo los ítems confirmados. Esta es la vista previa del bloque que iría dentro de las marcas de premisa.
      </p>
      {pending.length > 0 ? (
        <p className="mt-4 rounded-xl border border-[#f0e2bf] bg-[#fff8ea] px-4 py-3 text-sm">
          {pending.length} {pending.length === 1 ? 'ítem' : 'ítems'} sin confirmar {pending.length === 1 ? 'queda' : 'quedan'} fuera: {pending.join(', ')}
        </p>
      ) : null}
      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_1fr]">
        <section className={`${card} p-4 text-sm`}>
          <h2 className="mb-3 font-semibold">Destinos</h2>
          <p>Constitution de Spec Kit</p>
          <p className="text-xs text-[#8a8a88]">.specify/memory/constitution.md</p>
          <p className="mt-3">Brief para /speckit.specify</p>
          <p className="text-xs text-[#8a8a88]">.context/brief.md</p>
          <p className="mt-3">AGENTS.md</p>
          <p className="text-xs text-[#8a8a88]">AGENTS.md</p>
        </section>
        <section className={`${card} p-4`}>
          <h2 className="mb-2 text-sm font-semibold">AGENTS.md · vista previa</h2>
          <pre className="overflow-x-auto rounded-lg bg-[#f7f7f6] p-3 text-xs leading-5">{preview}</pre>
        </section>
      </div>
    </div>
  )
}

export function SettingsScreen({ data }: { data: BoardData }) {
  const language = data.language === 'es' || data.language === undefined ? 'Español' : data.language
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight">Ajustes</h1>
      <p className="mt-1 max-w-2xl text-sm text-[#6f6f6d]">Todo se guarda en .context/config.yml, dentro de tu repo. Los cambios se revisan en un PR como cualquier archivo.</p>
      <section className={`${card} mt-5 divide-y divide-[#f0f0ee] p-2`}>
        <Setting label="Nombre del proyecto" hint="Aparece en el tablero y en los archivos generados." value={data.project} />
        <Setting label="Idioma de salida" hint="Idioma en que se escriben los archivos generados." value={language} />
        <div className="px-3 py-4">
          <p className="text-sm font-medium">Capas de arquitectura</p>
          <p className="text-xs text-[#8a8a88]">La vista de Arquitectura dibuja una franja por capa, en este orden.</p>
          <ol className="mt-3 space-y-2">
            {data.layers.map((layer, index) => (
              <li key={layer} className="flex items-center gap-3 rounded-lg border border-[#e4e4e1] px-3 py-2 text-sm">
                <span className="text-[#8a8a88]">{index + 1}</span>
                {layer}
              </li>
            ))}
          </ol>
        </div>
        <div className="px-3 py-4">
          <p className="text-sm font-medium">Prefijos de ID</p>
          <p className="text-xs text-[#8a8a88]">Los IDs no cambian después de creados, aunque cambie el título.</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {(['BR', 'AR', 'DT', 'HR'] as ItemType[]).map((type) => (
              <div key={type}>
                <dt className="text-xs text-[#8a8a88]">{typeTitle[type]}</dt>
                <dd className="mt-1 font-medium">{type}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="px-3 py-4 text-sm">
          <p className="font-medium">Destinos</p>
          <p className="text-xs text-[#8a8a88]">Archivos que premisa puede escribir al generar.</p>
          <p className="mt-2">Spec Kit (constitution y brief)</p>
          <p>AGENTS.md</p>
        </div>
      </section>
    </div>
  )
}

function Setting({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-[#8a8a88]">{hint}</p>
      </div>
      <p className="rounded-lg border border-[#e4e4e1] px-3 py-2 text-sm">{value}</p>
    </div>
  )
}

function FieldTable({ item }: { item: BoardItem }) {
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-semibold">Campos</h3>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-[#8a8a88]">
          <tr>
            <th className="pb-2 font-medium">Nombre</th>
            <th className="pb-2 font-medium">Tipo</th>
            <th className="pb-2 font-medium">Regla</th>
          </tr>
        </thead>
        <tbody>
          {(item.fields ?? []).map((field) => (
            <tr key={field.name} className="border-t border-[#f2f2f0]">
              <td className="py-2 font-mono text-xs">{field.name}</td>
              <td className="py-2">{field.type}</td>
              <td className="py-2 text-[#6f6f6d]">{field.rule ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SourceBlock({ item }: { item: BoardItem }) {
  const preview = item.sourcePreview
  if (!preview) return null
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p>
          <span className="font-semibold text-[#1a1a1a]">Fuente</span>
          <span className="ml-2 text-[#6f6f6d]">.context/{preview.file}:{preview.focus}</span>
        </p>
        <a className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#1a1a1a]" href={`#origen-${item.id}`}>
          <ArrowUpRight size={14} />
          Abrir origen
        </a>
      </div>
      <pre id={`origen-${item.id}`} className="mt-3 overflow-x-auto rounded-lg bg-[#f7f7f5] py-2 font-mono text-[13px] leading-6 text-[#1a1a1a]">
        {preview.lines.map((line) => (
          <div key={line.number} className={line.number === preview.focus ? 'bg-[#f6e7a3]' : undefined}>
            <span className="mr-4 inline-block w-6 text-right text-[#b0b0ae] tabular-nums">{line.number}</span>
            {line.text}
          </div>
        ))}
      </pre>
    </div>
  )
}

function Detail({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <div className="flex gap-3 border-t border-[#f2f2f0] py-2 first:border-t-0">
      <span className="w-24 shrink-0 text-[#8a8a88]">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" className={`cursor-pointer rounded-full px-3 py-1 text-sm ${active ? 'bg-[#1a1a1a] text-white' : 'bg-white text-[#1a1a1a] ring-1 ring-[#e4e4e1]'}`} onClick={onClick}>
      {children}
    </button>
  )
}

function IdPill({ id }: { id: string }) {
  return <span className="inline-block rounded bg-[#f3f3f1] px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-[#5c5c5a]">{id}</span>
}

function StatusTag({ tone }: { tone: 'propuesto' | 'error' }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone === 'error' ? 'bg-[#fde8e8] text-[#b42318]' : 'bg-[#fbf3dc] text-[#9a6b12]'}`}>
      {tone === 'error' ? 'Con error' : 'Propuesto'}
    </span>
  )
}

function ItemStatus({ item }: { item: BoardItem }) {
  if (item.status === 'propuesto') return <StatusTag tone="propuesto" />
  return <span className="inline-flex items-center gap-1 text-sm text-[#3f3f3d]"><Check size={14} /> Confirmado</span>
}

type AttentionRow = {
  id: string
  title: string
  tone: 'propuesto' | 'error'
  kind: string
  meta: string
  line: number
  message: string
  item?: BoardItem
}

function attention(data: BoardData): AttentionRow[] {
  const rows: AttentionRow[] = []
  const flagged = new Set((data.issues ?? []).map((issue) => /([A-Z]{2}-\d{3})\.md$/.exec(issue.file)?.[1]).filter((id): id is string => Boolean(id)))
  for (const item of data.items) {
    if (flagged.has(item.id)) continue
    if (item.status !== 'propuesto') continue
    rows.push({
      id: item.id,
      title: item.title,
      tone: 'propuesto',
      kind: typeSingular[item.type],
      meta: `${typeSingular[item.type]} · ${sourceFile(item)}`,
      line: item.sourcePreview?.focus ?? 1,
      message: '',
      item,
    })
  }
  for (const rejected of data.rejected ?? []) {
    rows.push({
      id: rejected.id,
      title: rejected.title,
      tone: 'error',
      kind: rejected.type ? typeSingular[rejected.type] : 'Archivo',
      meta: errorMeta(rejected),
      line: rejected.line,
      message: rejected.message,
    })
  }
  return rows.sort((left, right) => left.id.localeCompare(right.id))
}

function entityNodes(items: BoardItem[]): { item: BoardItem; link?: string }[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const owner = items.find((item) => (item.relations?.length ?? 0) > 0)
  if (!owner) return items.map((item) => ({ item }))
  const linked = (owner.relations ?? [])
    .map((relation) => ({ target: byId.get(relation.target), cardinality: relation.cardinality }))
    .filter((entry): entry is { target: BoardItem; cardinality: string } => Boolean(entry.target))
  const nodes: { item: BoardItem; link?: string }[] = []
  if (linked[0]) nodes.push({ item: linked[0].target })
  nodes.push({ item: owner, link: linked[0] ? cardinalityLabel(linked[0].cardinality) : undefined })
  for (const extra of linked.slice(1)) nodes.push({ item: extra.target, link: extra.cardinality === '1-N' ? 'N:1' : cardinalityLabel(extra.cardinality) })
  const used = new Set(nodes.map((node) => node.item.id))
  for (const item of items) if (!used.has(item.id)) nodes.push({ item })
  return nodes
}

function agentsPreview(items: BoardItem[]): string {
  const lines = ['# Instrucciones para agentes', '', '<!-- premisa:start -->', '', '## Arquitectura']
  for (const item of items.filter((item) => item.type === 'AR')) {
    const where = item.layer ? `${item.layer}: ` : item.stance === 'usar' ? 'Usar ' : item.stance === 'evitar' ? 'Evitar ' : ''
    lines.push(`- [${item.id}] ${where}${item.title}`)
  }
  lines.push('', '## Calidad')
  for (const item of items.filter((item) => item.type === 'HR')) {
    lines.push(`- [${item.id}] ${momentHint[item.when ?? ''] ?? item.when}: '${item.command}'.`)
  }
  lines.push('', '<!-- premisa:end -->')
  return lines.join('\n')
}

function typeIntro(type: ItemType, total: number, confirmed: number, proposed: number, errors: number): string {
  if (type === 'BR') return `${total} reglas · ${confirmed} confirmadas · ${proposed} propuesta. La tabla funciona siempre; el diagrama aparece cuando las reglas tienen flow y order.`
  if (type === 'AR') {
    return proposed === 0
      ? `${total} reglas, todas confirmadas. Las capas y su orden se declaran en .context/config.yml.`
      : `${total} reglas · ${confirmed} confirmadas · ${proposed} propuestas. Las capas y su orden se declaran en .context/config.yml.`
  }
  if (type === 'DT') return `${total} entidades · ${confirmed} confirmadas · ${proposed} propuesta. Las líneas llevan la cardinalidad de cada relación.`
  return `${total} reglas · ${confirmed} confirmadas · ${errors} con error. Premisa las documenta; las hace cumplir tu agente o el CI.`
}

function titleOf(data: BoardData, id: string): string {
  return data.items.find((item) => item.id === id)?.title ?? id
}

function sourceFile(item: BoardItem): string {
  return item.source.replace(/^sources\//, '').replace('#L', ':')
}

function detectedWhen(rows: AttentionRow[]): string {
  const times = rows.flatMap((row) => (row.item?.modifiedAt ? [row.item.modifiedAt] : []))
  const latest = times.sort().at(-1)
  if (!latest) return '.'
  const when = relativeTime(latest)
  return when ? ` ${when}.` : '.'
}

function errorMeta(rejected: RejectedItem): string {
  if (rejected.field === 'when' && rejected.value) return `${rejected.field}: ${rejected.value} no es válido · línea ${rejected.line}`
  return `${rejected.field}: ${rejected.message} · línea ${rejected.line}`
}

function referenceIds(item: BoardItem): string[] {
  const refs = [...(item.related ?? []), ...(item.relations ?? []).map((relation) => relation.target), ...(item.appliesTo ?? [])]
  return [...new Set(refs.filter((ref) => /^(BR|AR|DT|HR)-\d{3}$/.test(ref)))]
}

function joinSpanish(values: string[]): string {
  if (values.length <= 1) return values[0] ?? ''
  if (values.length === 2) return `${values[0]} y ${values[1]}`
  return `${values.slice(0, -1).join(', ')} y ${values.at(-1)}`
}

function duplicateTitle(data: BoardData, item: BoardItem): boolean {
  return data.items.some((entry) => entry.id !== item.id && entry.title === item.title)
}

function missingRefs(data: BoardData, item: BoardItem): string[] {
  const known = new Set(data.items.map((entry) => entry.id))
  const refs = [...(item.related ?? []), ...(item.relations ?? []).map((relation) => relation.target), ...(item.appliesTo ?? []).filter((value) => /^(BR|AR|DT|HR)-\d{3}$/.test(value))]
  return refs.filter((ref) => !known.has(ref))
}
