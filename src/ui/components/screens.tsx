import { ArrowDown, ArrowUp, Check, ChevronDown, CircleAlert, Copy, ExternalLink, Search, SquareCheck, X } from 'lucide-react'
import { DecisionDiagram } from '@/components/decision-diagram'
import { LayerStack } from '@/components/layer-stack'
import { EntityDiagram } from '@/components/entity-diagram'
import { ENTITY_WIDTH, layoutEntities } from '@/lib/entity-layout'
import { Fragment, useEffect, useRef, useState } from 'react'
import { EmptyNotice, MissingContextNotice } from '@/components/notices'
import {
  attention,
  groupRows,
  matchesQuery,
  proposedSources,
  reviewRowActions,
  reviewTypeLabel,
  reviewTypeOrder,
  rowType,
  type AttentionRow,
} from '@/lib/attention'
import { sameLineGroups } from '../../core/review-checks'
import { nextPendingId, reviewKeyAction } from '@/lib/review-keys'
import { AmberNotice, button44, checkboxClass, primary44, Segmented, SelectionStrip } from '@/components/controls'
import { RowMenu } from '@/components/row-menu'
import { cardinalityLabel, missingContext } from '@/lib/format'
import type { BoardData, BoardItem, ExportDocName, ItemType, RejectedItem } from '@/lib/types'

/** Previous/next in the review detail: compact with a mouse, 44 px on touch screens. */
const navButton =
  'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:size-11'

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

const card = 'rounded-xl border border-gray-200 bg-white'
const outlineButton =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50'
const exportButton =
  'cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-sm text-gray-900 hover:bg-gray-50'
const primaryButton = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60'

export function ReviewScreen({
  data,
  selectedId,
  pendingId,
  confirmError,
  reviewed,
  onSelect,
  onOpenItem,
  onConfirm,
  onDiscard,
  onEdit,
}: {
  data: BoardData
  selectedId: string | null
  pendingId: string | null
  confirmError: string | null
  reviewed: number
  onSelect: (id: string) => void
  onOpenItem: (id: string) => void
  onConfirm: (ids: string[]) => Promise<boolean>
  onDiscard: (ids: string[]) => Promise<boolean>
  onEdit: (id: string) => void
}) {
  const rows = attention(data)
  const [tab, setTab] = useState<ItemType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [kept, setKept] = useState<Set<string>>(() => new Set())
  const visible = rows.filter((row) => (tab === 'all' || rowType(row) === tab) && matchesQuery(row, query))
  const groups = groupRows(visible)
  const ordered = groups.flatMap((group) => group.rows)
  const orderedIds = ordered.map((row) => row.id)
  const selected = ordered.find((row) => row.id === selectedId) ?? ordered[0] ?? null
  const index = selected ? ordered.indexOf(selected) : -1
  const proposedRows = rows.filter((row) => row.tone === 'propuesto')
  const pendingIds = new Set(ordered.filter((row) => row.tone === 'propuesto').map((row) => row.id))
  const errors = rows.length - proposedRows.length
  const sources = proposedSources(rows)
  const sameLine = sameLineGroups(data.items)
  const busy = pendingId !== null
  const checkedRows = rows.filter((row) => checked.has(row.id) && row.item)
  const checkedProposed = checkedRows.filter((row) => row.tone === 'propuesto').map((row) => row.id)
  const visibleSelectable = ordered.filter((row) => row.item)
  const allChecked = visibleSelectable.length > 0 && visibleSelectable.every((row) => checked.has(row.id))
  const listRef = useRef<HTMLDivElement>(null)

  function afterAct(row: AttentionRow, pendingOnly: boolean): string | null {
    if (pendingOnly) return nextPendingId(orderedIds, pendingIds, row.id)
    return ordered[index + 1]?.id ?? ordered[index - 1]?.id ?? null
  }

  async function act(row: AttentionRow, action: 'confirm' | 'discard') {
    if (!row.item || busy) return
    if (action === 'confirm' && row.tone !== 'propuesto') return
    const next = afterAct(row, action === 'confirm')
    const ok = action === 'confirm' ? await onConfirm([row.id]) : await onDiscard([row.id])
    if (ok && next) onSelect(next)
  }

  async function bulk(ids: string[], action: 'confirm' | 'discard') {
    if (ids.length === 0 || busy) return
    const ok = action === 'confirm' ? await onConfirm(ids) : await onDiscard(ids)
    if (ok) setChecked((current) => new Set([...current].filter((id) => !ids.includes(id))))
  }

  function toggle(id: string) {
    setChecked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleGroup(key: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const keys = useRef({ orderedIds, selected, act, toggle, onEdit })
  keys.current = { orderedIds, selected, act, toggle, onEdit }
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const state = keys.current
      const action = reviewKeyAction(event, state.orderedIds, state.selected?.id ?? null)
      if (!action) return
      event.preventDefault()
      const current = state.selected
      if (action.type === 'select') onSelect(action.id)
      else if (!current) return
      else if (action.type === 'confirm') void state.act(current, 'confirm')
      else if (action.type === 'discard') void state.act(current, 'discard')
      else if (action.type === 'edit' && current.item) state.onEdit(current.id)
      else if (action.type === 'toggle' && current.item) state.toggle(current.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onSelect])

  useEffect(() => {
    if (!selected) return
    listRef.current?.querySelector(`[data-row="${selected.id}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selected?.id])

  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Revisión</h1>
        <div className="mt-5">
          <MissingContextNotice />
        </div>
      </div>
    )
  }

  const tabs = [
    { value: 'all' as const, label: 'Todos', count: rows.length },
    ...reviewTypeOrder.map((type) => ({ value: type, label: reviewTypeLabel[type], count: rows.filter((row) => rowType(row) === type).length })),
  ]

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-6.375rem)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Revisión</h1>
          <p className="mt-1 text-sm text-gray-500">
            {proposedRows.length} {proposedRows.length === 1 ? 'propuesto' : 'propuestos'}
            {sources.length === 1 ? (
              <>
                {' desde '}
                <code className="font-mono text-[13px] text-gray-700">{sources[0]}</code>
              </>
            ) : sources.length > 1 ? (
              ` desde ${sources.length} fuentes`
            ) : null}
            {` · ${reviewed} ${reviewed === 1 ? 'revisado' : 'revisados'}`}
            {errors > 0 ? ` · ${errors} con error` : ''}. Solo lo que confirmes se exporta.
          </p>
        </div>
        {proposedRows.length > 0 ? (
          <div className="flex gap-2">
            <button
              type="button"
              className={button44}
              disabled={busy}
              onClick={() => {
                if (window.confirm(`¿Descartar los ${proposedRows.length} ítems propuestos? Podrás deshacerlo durante unos segundos.`)) {
                  void bulk(proposedRows.map((row) => row.id), 'discard')
                }
              }}
            >
              Descartar todo
            </button>
            <button type="button" className={primary44} disabled={busy} onClick={() => void bulk(proposedRows.map((row) => row.id), 'confirm')}>
              <Check size={16} />
              {pendingId === '*' ? 'Guardando…' : `Confirmar ${proposedRows.length}`}
            </button>
          </div>
        ) : null}
      </div>
      {confirmError ? (
        <p role="alert" className="mt-3 text-sm text-[#991b1b]">
          {confirmError}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Filtrar por tipo" value={tab} options={tabs} onChange={setTab} />
        <label className="flex h-11 w-full items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm focus-within:border-gray-900 sm:w-80">
          <Search size={16} className="text-gray-400" aria-hidden />
          <span className="sr-only">Filtrar por texto o ID</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar por texto o ID"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-gray-400"
          />
        </label>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(320px,440px)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section className={`${card} flex min-h-0 flex-col overflow-hidden max-lg:max-h-[70vh]`} aria-label="Ítems por revisar">
          <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2">
            <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={allChecked}
                ref={(element) => {
                  if (element) element.indeterminate = !allChecked && checkedRows.length > 0
                }}
                disabled={visibleSelectable.length === 0}
                onChange={() => setChecked(allChecked ? new Set() : new Set(visibleSelectable.map((row) => row.id)))}
              />
              <span aria-live="polite">
                {checkedRows.length > 0 ? `${checkedRows.length} ${checkedRows.length === 1 ? 'seleccionado' : 'seleccionados'}` : 'Seleccionar todo'}
              </span>
            </label>
            {checkedRows.length > 0 ? (
              <div className="flex gap-2">
                <button type="button" className={button44} disabled={busy} onClick={() => void bulk(checkedRows.map((row) => row.id), 'discard')}>
                  Descartar
                </button>
                {checkedProposed.length > 0 ? (
                  <button type="button" className={primary44} disabled={busy} onClick={() => void bulk(checkedProposed, 'confirm')}>
                    Confirmar {checkedProposed.length}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
            {ordered.length === 0 ? (
              <div className="p-4">
                <EmptyNotice>{rows.length === 0 ? 'No hay ítems por revisar.' : 'Ningún ítem coincide con este filtro.'}</EmptyNotice>
              </div>
            ) : null}
            {groups.map((group) => {
              const key = group.type ?? 'otros'
              const isCollapsed = collapsed.has(key)
              const groupProposed = group.rows.filter((row) => row.tone === 'propuesto').map((row) => row.id)
              const groupLabel = group.type ? reviewTypeLabel[group.type] : 'Otros'
              return (
                <div key={key} role="group" aria-label={groupLabel}>
                  <div className="sticky top-0 z-10 flex min-h-11 items-center justify-between gap-2 border-b border-gray-100 bg-white px-4 text-sm">
                    <button type="button" className="flex h-11 cursor-pointer items-center gap-2 font-medium" onClick={() => toggleGroup(key)} aria-expanded={!isCollapsed}>
                      <ChevronDown size={16} className={`text-gray-500 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} aria-hidden />
                      {groupLabel}
                      <span className="font-normal text-gray-400">{group.rows.length}</span>
                    </button>
                    {groupProposed.length > 0 ? (
                      <button
                        type="button"
                        className="h-11 cursor-pointer px-1 font-medium underline underline-offset-2 disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void bulk(groupProposed, 'confirm')}
                      >
                        Confirmar {groupProposed.length}
                      </button>
                    ) : null}
                  </div>
                  {isCollapsed ? null : (
                    <ul>
                      {group.rows.map((row) => (
                        <li
                          key={row.id}
                          data-row={row.id}
                          className={`flex min-h-11 items-center gap-3 border-b border-gray-100 px-4 text-sm ${
                            selected?.id === row.id ? 'bg-gray-100' : 'hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className={checkboxClass}
                            aria-label={`Seleccionar ${row.id}`}
                            checked={checked.has(row.id)}
                            disabled={!row.item}
                            onChange={() => toggle(row.id)}
                          />
                          <button
                            type="button"
                            aria-current={selected?.id === row.id ? 'true' : undefined}
                            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                            onClick={() => {
                              onSelect(row.id)
                              // List and detail are stacked below lg: bring the detail into view.
                              if (window.matchMedia('(max-width: 1023.98px)').matches) {
                                requestAnimationFrame(() => document.getElementById('review-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
                              }
                            }}
                          >
                            <IdPill id={row.id} />
                            <span className="min-w-0 flex-1 truncate text-gray-900">{row.title}</span>
                            {row.tone === 'error' ? (
                              <span className="shrink-0 text-xs font-medium text-[#b42318]">error :{row.line}</span>
                            ) : (
                              <span className="shrink-0 font-mono text-xs text-gray-400 tabular-nums">:{row.line}</span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
          <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-400 pointer-coarse:hidden">
            Atajos: J/K moverse · C confirmar y seguir · X descartar · E editar · Espacio seleccionar
          </p>
        </section>

        {selected ? (
          <ReviewDetail
            data={data}
            row={selected}
            position={index + 1}
            total={ordered.length}
            siblings={(sameLine[selected.id] ?? []).filter((id) => !kept.has(pairKey(selected.id, id)))}
            pendingId={pendingId}
            onPrevious={index > 0 ? () => onSelect(ordered[index - 1]!.id) : undefined}
            onNext={ordered[index + 1] ? () => onSelect(ordered[index + 1]!.id) : undefined}
            onEdit={() => onEdit(selected.id)}
            onOpenItem={onOpenItem}
            onConfirm={() => void act(selected, 'confirm')}
            onDiscard={() => void act(selected, 'discard')}
            onKeepApart={(ids) => setKept((current) => new Set([...current, ...ids.map((id) => pairKey(selected.id, id))]))}
            onMerge={(ids) => void bulk(ids, 'discard')}
          />
        ) : (
          <p className={`${card} p-6 text-sm text-gray-500`}>
            {rows.length === 0 ? 'No hay ítems por revisar. Los propuestos y los archivos con error aparecen acá.' : 'Ningún ítem coincide con este filtro.'}
          </p>
        )}
      </div>
    </div>
  )
}

function pairKey(left: string, right: string): string {
  return [left, right].sort().join('|')
}

const kindLabel: Record<string, string> = { capa: 'Capa', patron: 'Patrón' }

function ReviewDetail({
  data,
  row,
  position,
  total,
  siblings,
  pendingId,
  onPrevious,
  onNext,
  onEdit,
  onOpenItem,
  onConfirm,
  onDiscard,
  onKeepApart,
  onMerge,
}: {
  data: BoardData
  row: AttentionRow
  position: number
  total: number
  siblings: string[]
  pendingId: string | null
  onPrevious?: () => void
  onNext?: () => void
  onEdit: () => void
  onOpenItem: (id: string) => void
  onConfirm: () => void
  onDiscard: () => void
  onKeepApart: (ids: string[]) => void
  onMerge: (ids: string[]) => void
}) {
  const item = row.item
  const actions = reviewRowActions(row)
  const busy = pendingId !== null
  const confirming = pendingId === row.id
  const refs = item ? referenceIds(item) : []
  const missing = item ? missingRefs(data, item) : []
  const referenceLabel =
    refs.length === 0
      ? 'Las referencias existen'
      : missing.length === 0
        ? `Referencias a ${joinSpanish(refs)} existen`
        : `Falta ${joinSpanish(missing)}`
  return (
    <article id="review-detail" className={`${card} @container min-h-0 min-w-0 scroll-mt-32 overflow-y-auto p-4 sm:p-5`} aria-label={`Detalle de ${row.id}`}>
      <header>
        {/* Same layout for every item: meta and navigation on one row, title below, actions after. */}
        <div className="flex items-center gap-3">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
            <IdPill id={row.id} />
            <span className="truncate">{row.kind}</span>
            <StatusTag tone={row.tone} />
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-1 font-mono text-xs whitespace-nowrap text-gray-500 tabular-nums" aria-live="polite">
              {position} de {total}
            </span>
            <button type="button" className={navButton} aria-label="Ítem anterior (K)" disabled={!onPrevious} onClick={onPrevious}>
              <ArrowUp size={16} />
            </button>
            <button type="button" className={navButton} aria-label="Ítem siguiente (J)" disabled={!onNext} onClick={onNext}>
              <ArrowDown size={16} />
            </button>
          </div>
        </div>
        <h2 className="mt-3 text-lg leading-snug font-semibold tracking-tight break-words text-gray-900 @xl:text-xl">{row.title}</h2>
        {item ? (
          <div className="mt-4 grid grid-cols-2 gap-2 @md:flex @md:flex-wrap @md:justify-end">
            {actions.discard ? (
              <button type="button" className={button44} disabled={busy} onClick={onDiscard}>
                Descartar
              </button>
            ) : null}
            {actions.edit ? (
              <button type="button" className={button44} onClick={onEdit}>
                Editar
              </button>
            ) : null}
            {actions.confirm ? (
              <button type="button" className={`${primary44} col-span-2 -order-1 justify-center @md:order-none`} disabled={busy} onClick={onConfirm}>
                <Check size={16} />
                {confirming ? 'Confirmando…' : 'Confirmar y seguir'}
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {row.tone === 'error' ? (
        <p className="mt-4 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
          {row.message} · línea {row.line}
        </p>
      ) : item ? (
        <>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-gray-100 px-3 py-2.5 text-sm text-gray-700">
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

          {item.reviewNote ? (
            <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
              <p className="font-medium text-gray-900">Volvió a revisión</p>
              <p className="mt-0.5 whitespace-pre-line text-gray-600">{item.reviewNote}</p>
            </div>
          ) : null}

          {siblings.length > 0 ? (
            <div className="mt-4">
              <AmberNotice
                icon={<CircleAlert size={18} />}
                actions={
                  <>
                    <button type="button" className={button44} onClick={() => onKeepApart(siblings)}>
                      Mantener separadas
                    </button>
                    <button
                      type="button"
                      className={button44}
                      disabled={busy}
                      title={`Se queda ${row.id} y se descarta ${joinSpanish(siblings)}`}
                      onClick={() => onMerge(siblings)}
                    >
                      Unir
                    </button>
                  </>
                }
              >
                <span className="font-semibold">{joinSpanish([row.id, ...siblings])} salen de la misma línea.</span> ¿Son una sola regla?
              </AmberNotice>
            </div>
          ) : null}

          <div className="mt-5 text-sm">
            <Detail label="Capa" value={item.layer} />
            <Detail label="Clase" value={item.kind ? kindLabel[item.kind] : undefined} />
            {item.stance ? (
              <div className="flex gap-3 border-t border-gray-100 py-2 first:border-t-0">
                <span className="w-24 shrink-0 text-gray-400">Postura</span>
                {item.stance === 'evitar' ? (
                  <span className="inline-flex items-center gap-1.5 text-[#9f1239]"><X size={14} /> Evitar</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5"><Check size={14} /> Usar</span>
                )}
              </div>
            ) : null}
            <Detail label="Flujo" value={item.flow ? `${item.flow}${item.order !== undefined ? ` · ${item.order}` : ''}` : undefined} />
            <Detail label="Comando" value={item.command} />
            <div className="flex gap-3 border-t border-gray-100 py-2 first:border-t-0">
              <span className="w-24 shrink-0 text-gray-400">Archivo</span>
              <button type="button" className="cursor-pointer font-mono text-[13px] text-gray-700 underline-offset-2 hover:underline" onClick={() => onOpenItem(item.id)}>
                .context/items/{item.id}.md
              </button>
            </div>
          </div>

          {item.fields ? <FieldTable item={item} /> : null}
          {item.when && item.then ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">Si</p>
                <p className="mt-1 font-medium">{item.when}</p>
              </div>
              <div className="rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">Entonces</p>
                <p className="mt-1 font-medium">{item.then}</p>
              </div>
            </div>
          ) : null}
          {item.relations && item.relations.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-400">Relaciones</span>
              {item.relations.map((relation) => (
                <span key={relation.target} className="rounded-lg border border-gray-200 px-2.5 py-1 text-gray-900">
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

type RowActions = {
  busy: boolean
  onOpenItem: (id: string) => void
  onEdit: (id: string) => void
  onReview: (id: string) => void
  onSendBack: (ids: string[]) => Promise<boolean>
}

export function TypeScreen({
  data,
  type,
  pendingId,
  onOpenItem,
  onEdit,
  onReview,
  onSendBack,
}: {
  data: BoardData
  type: ItemType
  pendingId: string | null
  onOpenItem: (id: string) => void
  onEdit: (id: string) => void
  onReview: (id: string) => void
  onSendBack: (ids: string[]) => Promise<boolean>
}) {
  const actions: RowActions = { busy: pendingId !== null, onOpenItem, onEdit, onReview, onSendBack }
  const items = data.items.filter((item) => item.type === type)
  const rejected = (data.rejected ?? []).filter((item) => item.type === type)
  const confirmed = items.filter((item) => item.status === 'confirmado').length
  const proposed = items.filter((item) => item.status === 'propuesto').length
  const total = items.length + rejected.length
  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{typeTitle[type]}</h1>
        <div className="mt-5">
          <MissingContextNotice />
        </div>
      </div>
    )
  }
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{typeTitle[type]}</h1>
          {total > 0 ? <p className="mt-1 text-sm text-gray-500">{typeIntro(type, total, confirmed, proposed, rejected.length)}</p> : null}
        </div>
      </div>
      <div className="mt-5 space-y-4">
        {type === 'BR' && items.length === 0 ? <EmptyPanel>Todavía no hay reglas de negocio.</EmptyPanel> : null}
        {type === 'BR' && items.length > 0 ? <BusinessView items={items} actions={actions} /> : null}
        {type === 'AR' ? <ArchitectureView data={data} items={items} actions={actions} /> : null}
        {type === 'DT' && items.length === 0 ? <EmptyPanel>Todavía no hay estructuras de datos.</EmptyPanel> : null}
        {type === 'DT' && items.length > 0 ? <EntityView items={items} actions={actions} /> : null}
        {type === 'HR' && total === 0 ? <EmptyPanel>Todavía no hay reglas de calidad.</EmptyPanel> : null}
        {type === 'HR' && total > 0 ? <QualityView items={items} rejected={rejected} actions={actions} /> : null}
      </div>
    </div>
  )
}

function BusinessView({ items, actions }: { items: BoardItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const selection = useRowSelection(items)
  const [filter, setFilter] = useState<'all' | 'confirmado' | 'propuesto'>('all')
  const rows = items
    .filter((item) => filter === 'all' || item.status === filter)
    .sort((left, right) => left.id.localeCompare(right.id))

  return (
    <>
      <section className={`${card} p-4`}>
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Tabla de decisión</h2>
          <Segmented
            label="Filtrar reglas por estado"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Todas', count: items.length },
              { value: 'confirmado', label: 'Confirmadas', count: items.filter((item) => item.status === 'confirmado').length },
              { value: 'propuesto', label: 'Propuestas', count: items.filter((item) => item.status === 'propuesto').length },
            ]}
          />
        </header>
        <SendBackStrip selection={selection} items={items} noun={['regla seleccionada', 'reglas seleccionadas']} actions={actions} />
        <table className="stack-table w-full text-left text-sm">
          <thead className="text-xs text-gray-400">
            <tr>
              <th className="w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={rows.map((item) => item.id)} label="Seleccionar todas las reglas" /></th>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Si</th>
              <th className="pb-2 font-medium">Entonces</th>
              <th className="pb-2 font-medium">Flujo</th>
              <th className="pb-2 font-medium">Estado</th>
              <th className="w-12 pb-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="border-t border-gray-100 py-3 text-gray-500">
                  Ninguna regla coincide con este filtro.
                </td>
              </tr>
            ) : null}
            {rows.map((item) => (
              <tr key={item.id} className={`cursor-pointer border-t border-gray-100 ${selection.has(item.id) ? 'bg-gray-100' : ''}`} onClick={() => onOpenItem(item.id)}>
                <td data-cell="select" className="py-1"><RowCheckbox selection={selection} id={item.id} /></td>
                <td className="py-3 pr-3"><IdPill id={item.id} /></td>
                <td data-label="Si" className="py-3 pr-3">{item.when}</td>
                <td data-label="Entonces" className="py-3 pr-3">{item.then}</td>
                <td data-label="Flujo" className="py-3 pr-3 text-xs whitespace-nowrap text-gray-500">{item.flow ? `${item.flow} · paso ${item.order ?? '?'}` : 'Sin flujo'}</td>
                <td data-label="Estado" className="py-3"><ItemStatus item={item} /></td>
                <td data-cell="menu" className="py-1 text-right"><ItemRowMenu item={item} actions={actions} /></td>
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

function ArchitectureView({ data, items, actions }: { data: BoardData; items: BoardItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const patterns = items.filter((item) => item.kind === 'patron' || item.stance)
  const selection = useRowSelection(patterns)
  return (
    <>
      <section className={`${card} p-4`}>
        <h2 className="font-semibold break-words">
          Capas{' '}
          <span className="font-normal text-gray-400">
            {data.layers.length === 0 ? 'sin capas en la configuración' : `layers: [${data.layers.join(', ')}]`}
          </span>
        </h2>
        {data.layers.length === 0 ? <p className="mt-4 text-sm text-gray-500">Todavía no hay capas. Se declaran en Ajustes.</p> : null}
        {data.layers.length > 0 ? (
          <div className="mt-4">
            <LayerStack layers={data.layers} items={items} showUnlayered={false} onOpenItem={onOpenItem} />
          </div>
        ) : null}
      </section>
      <section className={`${card} p-4`}>
        <h2 className="mb-3 font-semibold">Patrones</h2>
        {patterns.length === 0 ? <p className="text-sm text-gray-500">Todavía no hay patrones.</p> : null}
        {patterns.length > 0 ? (
        <>
        <SendBackStrip selection={selection} items={patterns} noun={['patrón seleccionado', 'patrones seleccionados']} actions={actions} />
        <table className="stack-table w-full text-left text-sm">
          <thead className="text-xs text-gray-400">
            <tr>
              <th className="w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={patterns.map((item) => item.id)} label="Seleccionar todos los patrones" /></th>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Postura</th>
              <th className="pb-2 font-medium">Patrón</th>
              <th className="pb-2 font-medium">Por qué</th>
              <th className="pb-2 font-medium">Estado</th>
              <th className="w-12 pb-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {patterns.map((item) => (
              <tr key={item.id} className={`cursor-pointer border-t border-gray-100 ${selection.has(item.id) ? 'bg-gray-100' : ''}`} onClick={() => onOpenItem(item.id)}>
                <td data-cell="select" className="py-1"><RowCheckbox selection={selection} id={item.id} /></td>
                <td className="py-3"><IdPill id={item.id} /></td>
                <td data-label="Postura" className="py-3">
                  {item.stance === 'evitar' ? (
                    <span className="inline-flex items-center gap-1.5 text-[#9f1239]"><X size={14} /> Evitar</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5"><Check size={14} /> Usar</span>
                  )}
                </td>
                <td data-label="Patrón" className="py-3 font-medium">{item.title}</td>
                <td data-label="Por qué" className="py-3 text-gray-500">{item.body || '—'}</td>
                <td data-label="Estado" className="py-3"><ItemStatus item={item} /></td>
                <td data-cell="menu" className="py-1 text-right"><ItemRowMenu item={item} actions={actions} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
        ) : null}
      </section>
    </>
  )
}

function EntityView({ items, actions }: { items: BoardItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const [selectedId, setSelectedId] = useState(
    items.find((item) => item.status === 'confirmado' && item.fields?.some((field) => field.rule))?.id ?? items[0]?.id ?? '',
  )
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  return (
    <>
      <section className={`${card} p-4`}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">Entidades y relaciones</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">Exportar</span>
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
        <EntityDiagram items={items} selectedId={selected?.id ?? ''} onSelect={setSelectedId} />
      </section>
      {selected ? (
        <section className={`${card} p-4`}>
          <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2">
              <IdPill id={selected.id} />
              <span className="font-semibold">{selected.title}</span>
              <ItemStatus item={selected} />
            </p>
            <span className="flex flex-wrap items-center gap-3">
              <button type="button" className="h-11 cursor-pointer px-1 text-sm font-medium underline underline-offset-2" onClick={() => onOpenItem(selected.id)}>
                Abrir ficha
              </button>
              {selected.status === 'confirmado' ? (
                <button type="button" className={button44} disabled={actions.busy} onClick={() => void actions.onSendBack([selected.id])}>
                  <SquareCheck size={16} />
                  Volver a revisión
                </button>
              ) : (
                <button type="button" className={button44} onClick={() => actions.onReview(selected.id)}>
                  Revisar
                </button>
              )}
            </span>
          </header>
          <FieldTable item={selected} />
          <p className="mt-3 text-xs text-gray-400">Fuente: .context/{selected.source.replace('#L', ':')}</p>
        </section>
      ) : null}
    </>
  )
}

function QualityView({ items, rejected, actions }: { items: BoardItem[]; rejected: RejectedItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const selection = useRowSelection(items)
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
          <h2 className="font-semibold text-gray-900">Pipeline</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">Exportar</span>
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
        <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
          {moments.map((moment, index) => (
            <Fragment key={moment}>
              {index > 0 ? <span className="rotate-90 self-center text-lg text-gray-400 md:rotate-0" aria-hidden="true">→</span> : null}
              <div className="min-w-0 flex-1 rounded-xl bg-gray-100 p-3">
                <p className="font-semibold text-gray-900">{momentTitle[moment]}</p>
                <p className="mt-0.5 text-xs text-gray-400">{momentHint[moment]}</p>
                <ul className="mt-3 space-y-2">
                  {items.some((item) => item.when === moment) ? null : <li className="text-sm text-gray-400">Sin reglas en este momento.</li>}
                  {items
                    .filter((item) => item.when === moment)
                    .map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="w-full cursor-pointer overflow-hidden rounded-lg border border-gray-200 bg-white text-left"
                          onClick={() => onOpenItem(item.id)}
                        >
                          <span className="block bg-gray-100 px-3 py-1.5 text-xs text-gray-500">{item.id}</span>
                          <span className="block px-3 pt-2 text-sm font-semibold text-gray-900">{item.title}</span>
                          <span className="block px-3 pt-1 pb-2.5 font-mono text-xs text-gray-400">{item.command}</span>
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
        <SendBackStrip selection={selection} items={items} noun={['regla seleccionada', 'reglas seleccionadas']} actions={actions} />
        <table className="stack-table w-full text-left text-sm">
          <thead className="text-xs text-gray-400">
            <tr>
              <th className="w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={items.map((item) => item.id)} label="Seleccionar todos los comandos" /></th>
              <th className="pb-2 font-medium">ID</th>
              <th className="pb-2 font-medium">Regla</th>
              <th className="pb-2 font-medium">Comando</th>
              <th className="pb-2 font-medium">Momento</th>
              <th className="pb-2 font-medium">Estado</th>
              <th className="w-12 pb-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && rejected.length === 0 ? (
              <tr>
                <td colSpan={7} className="border-t border-gray-100 py-3 text-gray-500">
                  Todavía no hay reglas de calidad.
                </td>
              </tr>
            ) : null}
            {items.map((item) => (
              <tr key={item.id} className={`cursor-pointer border-t border-gray-100 ${selection.has(item.id) ? 'bg-gray-100' : ''}`} onClick={() => onOpenItem(item.id)}>
                <td data-cell="select" className="py-1"><RowCheckbox selection={selection} id={item.id} /></td>
                <td className="py-3"><IdPill id={item.id} /></td>
                <td data-label="Regla" className="py-3">{item.title}</td>
                <td data-label="Comando" className="py-3 font-mono text-xs">{item.command}</td>
                <td data-label="Momento" className="py-3">{item.when ? momentTitle[item.when] : '—'}</td>
                <td data-label="Estado" className="py-3"><ItemStatus item={item} /></td>
                <td data-cell="menu" className="py-1 text-right"><ItemRowMenu item={item} actions={actions} /></td>
              </tr>
            ))}
            {rejected.map((item) => (
              <tr key={item.id} className="border-t border-gray-100">
                <td data-cell="select" className="py-1" />
                <td className="py-3"><IdPill id={item.id} /></td>
                <td data-label="Regla" className="py-3">{item.title}</td>
                <td data-label="Comando" className="py-3 font-mono text-xs">{item.command ?? '—'}</td>
                <td data-label="Momento" className="py-3">—</td>
                <td data-label="Estado" className="py-3"><StatusTag tone="error" /></td>
                <td className="py-1" />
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
            `<text x="${x + 16}" y="${78 + ruleIndex * 36}" font-size="12" fill="#6a7282">${escapeXml(rule.id)}</text><text x="${x + 16}" y="${96 + ruleIndex * 36}" font-size="14" font-weight="600" fill="#101828">${escapeXml(rule.title)}</text><text x="${x + 16}" y="${114 + ruleIndex * 36}" font-size="12" fill="#99a1af">${escapeXml(rule.command ?? '')}</text>`,
        )
        .join('')
      const arrow =
        index < rows.length - 1
          ? `<text x="${x + width + 16}" y="84" font-size="18" fill="#99a1af">→</text>`
          : ''
      return `<rect x="${x}" y="8" width="${width}" height="${height}" rx="12" fill="#f3f4f6"/><text x="${x + 16}" y="36" font-size="16" font-weight="600" fill="#101828">${escapeXml(row.title)}</text><text x="${x + 16}" y="56" font-size="12" fill="#99a1af">${escapeXml(row.hint)}</text>${rules}${arrow}`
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
  const layout = layoutEntities(items)
  const boxes = layout.nodes.map((node) => {
    const fields = (node.item.fields ?? []).map((field) => `${field.name}: ${field.type}`).join('\\n')
    return `  ${node.item.id}["${node.item.id} ${node.item.title}\\n${fields}"]`
  })
  const edges = layout.edges.map((edge) => `  ${edge.source} -->|${edge.label}| ${edge.target}`)
  return ['flowchart LR', ...boxes, ...edges].join('\n')
}

function entitySvg(items: BoardItem[]): string {
  const layout = layoutEntities(items)
  const margin = 16
  const lines = layout.edges
    .map((edge) => {
      const path = edge.points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x + margin} ${point.y + margin}`).join(' ')
      const x = edge.labelX + margin
      const y = edge.labelY + margin
      return `<path d="${path}" fill="none" stroke="#d1d5dc" stroke-width="1.25" marker-end="url(#arrow)"/><rect x="${x - 18}" y="${y - 10}" width="36" height="20" rx="4" fill="#ffffff"/><text x="${x}" y="${y + 4}" font-size="12" fill="#99a1af" text-anchor="middle">${escapeXml(edge.label)}</text>`
    })
    .join('')
  const boxes = layout.nodes
    .map((node) => {
      const x = node.x + margin
      const y = node.y + margin
      const proposed = node.item.status === 'propuesto'
      const fields = (node.item.fields ?? [])
        .map(
          (field, fieldIndex) =>
            `<text x="${x + 16}" y="${y + 64 + fieldIndex * 26}" font-size="13" fill="#101828">${escapeXml(field.name)}</text><text x="${x + ENTITY_WIDTH - 16}" y="${y + 64 + fieldIndex * 26}" font-size="13" fill="#99a1af" text-anchor="end">${escapeXml(field.type)}</text>`,
        )
        .join('')
      const stroke = proposed ? '#d4a04a' : '#e5e7eb'
      const fill = proposed ? '#fff8e8' : '#ffffff'
      const dash = proposed ? ' stroke-dasharray="4 3"' : ''
      return `<rect x="${x}" y="${y}" width="${ENTITY_WIDTH}" height="${node.height}" rx="12" fill="${fill}" stroke="${stroke}"${dash}/><text x="${x + 16}" y="${y + 30}" font-size="12" fill="#6a7282">${escapeXml(node.item.id)}</text><text x="${x + 72}" y="${y + 30}" font-size="14" font-weight="600" fill="#101828">${escapeXml(node.item.title)}</text>${fields}`
    })
    .join('')
  const width = layout.width + margin * 2
  const height = layout.height + margin * 2
  const marker = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#99a1af"/></marker></defs>'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${marker}${lines}${boxes}</svg>`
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

const EXPORT_PATH: Record<ExportDocName, string> = {
  constitution: '.specify/memory/constitution.md',
  brief: '.context/brief.md',
  agents: 'AGENTS.md',
}

/** Destinations an item of this type is written to, following the enabled destinations. */
function exportTargets(data: BoardData, type: ItemType): string[] {
  const destinations = data.destinations ?? { speckit: true, agents: true }
  if (type === 'BR' || type === 'DT') return destinations.speckit ? [EXPORT_PATH.brief] : []
  return [...(destinations.speckit ? [EXPORT_PATH.constitution] : []), ...(destinations.agents ? [EXPORT_PATH.agents] : [])]
}

/** Generated files that cite this id inside their premisa block today. */
function generatedFilesWith(data: BoardData, id: string): string[] {
  const byDoc = data.exports?.byDoc
  if (!byDoc) return []
  return (Object.keys(EXPORT_PATH) as ExportDocName[]).filter((doc) => byDoc[doc]?.cited.includes(id)).map((doc) => EXPORT_PATH[doc])
}

export function ItemScreen({
  data,
  id,
  pendingId,
  editing,
  onBack,
  onEdit,
  onEdited,
  onReview,
  onOpenType,
  onSendBack,
}: {
  data: BoardData
  id: string
  pendingId: string | null
  editing: boolean
  onBack: () => void
  onEdit: () => void
  onEdited: () => void
  onReview: (id: string) => void
  onOpenType: (type: ItemType) => void
  onSendBack: (note: string) => Promise<boolean>
}) {
  const [sendingBack, setSendingBack] = useState(false)
  const [note, setNote] = useState('')
  const fileRef = useRef<HTMLElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (editing) fileRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [editing, id])
  useEffect(() => {
    if (sendingBack) noteRef.current?.focus()
  }, [sendingBack])
  useEffect(() => {
    setSendingBack(false)
    setNote('')
  }, [id])
  const item = data.items.find((entry) => entry.id === id)
  const rejected = (data.rejected ?? []).find((entry) => entry.id === id)
  const [copied, setCopied] = useState(false)
  if (!item && rejected) {
    return (
      <div>
        <button type="button" className="cursor-pointer text-sm text-gray-500 underline-offset-2 hover:underline" onClick={onBack}>Volver</button>
        <h1 className="mt-3 text-2xl font-semibold break-words sm:text-[28px]">{rejected.title}</h1>
        <p className="mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
          {rejected.id} no se puede leer: en la línea {rejected.line}, {rejected.field}: {rejected.message}
        </p>
      </div>
    )
  }
  if (!item) return <p className="text-sm text-gray-500">Ese ítem no está en el contexto.</p>
  return (
    <div>
      <button type="button" className="cursor-pointer text-sm text-gray-500" onClick={onBack}>{typeTitle[item.type]}</button>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <IdPill id={item.id} />
            <ItemStatus item={item} />
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight break-words sm:text-[28px]">{item.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button44} onClick={onEdit}>
            Editar
          </button>
          {item.type === 'BR' || item.type === 'DT' ? (
            <button type="button" className={button44} onClick={() => onOpenType(item.type)}>
              Ver en el diagrama
            </button>
          ) : null}
          {item.status === 'confirmado' ? (
            <button
              type="button"
              className={`${button44} ${sendingBack ? 'border-gray-900' : ''}`}
              aria-expanded={sendingBack}
              aria-controls="send-back-panel"
              onClick={() => setSendingBack((value) => !value)}
            >
              <SquareCheck size={16} />
              Volver a revisión
            </button>
          ) : (
            <button type="button" className={button44} onClick={() => onReview(item.id)}>
              <SquareCheck size={16} />
              Revisar
            </button>
          )}
        </div>
      </div>

      {sendingBack && item.status === 'confirmado' ? (
        <section id="send-back-panel" aria-labelledby="send-back-title" className="mt-5 rounded-xl border border-gray-900 bg-white p-6">
          <h2 id="send-back-title" className="font-semibold text-gray-900">
            Volver {item.id} a revisión
          </h2>
          <p className="mt-1 text-sm text-gray-500">Pasa a propuesto y aparece en Revisión. Puedes volver a confirmarla cuando quieras.</p>
          {generatedFilesWith(data, item.id).length > 0 ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>
                Está en {joinSpanish(generatedFilesWith(data, item.id).map((file) => file))}. Al generar de nuevo, saldrá de{' '}
                {generatedFilesWith(data, item.id).length === 1 ? 'ese archivo' : 'esos archivos'}.
              </AmberNotice>
            </div>
          ) : null}
          <label className="mt-4 block text-sm text-gray-900" htmlFor="review-note">
            Motivo (opcional)
          </label>
          <textarea
            id="review-note"
            ref={noteRef}
            value={note}
            maxLength={2000}
            rows={3}
            placeholder="Ej.: la regla cambió con el nuevo plan de membresías"
            className="mt-2 block w-full resize-y rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none placeholder:text-gray-400 focus:border-gray-900"
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSendingBack(false)
            }}
          />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={button44} onClick={() => setSendingBack(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className={primary44}
              disabled={pendingId !== null}
              onClick={() => {
                void onSendBack(note).then((ok) => {
                  if (ok) {
                    setSendingBack(false)
                    setNote('')
                  }
                })
              }}
            >
              <SquareCheck size={16} />
              Volver a revisión
            </button>
          </div>
        </section>
      ) : null}
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {item.when ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={`${card} p-4`}><p className="text-xs text-gray-400">Si</p><p className="mt-1 text-lg font-medium">{item.when}</p></div>
              <div className={`${card} p-4`}><p className="text-xs text-gray-400">Entonces</p><p className="mt-1 text-lg font-medium">{item.then}</p></div>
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
            <Detail label="Motivo de revisión" value={item.status === 'propuesto' ? item.reviewNote : undefined} />
            <Detail
              label="Se exporta a"
              value={
                item.status === 'confirmado'
                  ? exportTargets(data, item.type).join(' · ') || undefined
                  : 'Nada mientras esté propuesto'
              }
            />
          </section>
          {item.fields ? <section className={`${card} p-4`}><FieldTable item={item} /></section> : null}
          <section ref={fileRef} id="archivo" className={`${card} scroll-mt-20 p-4 ${editing ? 'border-gray-900' : ''}`}>
            {editing ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-100 px-3 py-2 text-sm">
                <span>
                  Edita <code className="font-mono text-[13px]">.context/items/{item.id}.md</code> en tu editor. Premisa lo vuelve a leer al volver a esta pestaña.
                </span>
                <button type="button" className={button44} onClick={onEdited}>
                  Listo
                </button>
              </div>
            ) : null}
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
            <pre className="overflow-x-auto rounded-lg bg-gray-100 p-3 text-xs leading-5 text-gray-900">{item.document}</pre>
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
            {(item.related ?? []).length === 0 && (item.relations ?? []).length === 0 ? <li className="text-gray-400">Sin relacionados.</li> : null}
          </ul>
        </aside>
      </div>
    </div>
  )
}

export { GenerateScreen } from '@/components/generate-screen'

export { SettingsScreen } from '@/components/settings-screen'

function FieldTable({ item }: { item: BoardItem }) {
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-semibold">Campos</h3>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-gray-400">
          <tr>
            <th className="pb-2 font-medium">Nombre</th>
            <th className="pb-2 font-medium">Tipo</th>
            <th className="pb-2 font-medium">Regla</th>
          </tr>
        </thead>
        <tbody>
          {(item.fields ?? []).map((field) => (
            <tr key={field.name} className="border-t border-gray-100">
              <td className="py-2 font-mono text-xs">{field.name}</td>
              <td className="py-2">{field.type}</td>
              <td className="py-2 text-gray-500">{field.rule ?? '—'}</td>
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
          <span className="font-semibold text-gray-900">Fuente</span>
          <span className="ml-2 text-gray-500">.context/{preview.file}:{preview.focus}</span>
        </p>
        <a className="inline-flex cursor-pointer items-center gap-1 font-medium text-gray-900" href={`#origen-${item.id}`}>
          <ExternalLink size={14} />
          <span className="underline underline-offset-2">Abrir origen</span>
        </a>
      </div>
      <pre id={`origen-${item.id}`} className="mt-3 overflow-x-auto rounded-lg bg-gray-100 py-2 font-mono text-[13px] leading-6 text-gray-900">
        {preview.lines.map((line) => (
          <div key={line.number} className={line.number === preview.focus ? 'bg-[#f6e7a3]' : undefined}>
            <span className="mr-4 inline-block w-6 text-right text-gray-400 tabular-nums">{line.number}</span>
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
    <div className="flex gap-3 border-t border-gray-100 py-2 first:border-t-0">
      <span className="w-24 shrink-0 text-gray-400">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function IdPill({ id }: { id: string }) {
  return <span className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-gray-600">{id}</span>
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
  return <span className="inline-flex items-center gap-1 text-sm text-gray-700"><Check size={14} /> Confirmado</span>
}

function EmptyPanel({ children }: { children: string }) {
  return (
    <section className={`${card} px-4 py-6`}>
      <EmptyNotice>{children}</EmptyNotice>
    </section>
  )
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

function referenceIds(item: BoardItem): string[] {
  const refs = [...(item.related ?? []), ...(item.relations ?? []).map((relation) => relation.target), ...(item.appliesTo ?? [])]
  return [...new Set(refs.filter((ref) => /^[A-Z]{2,4}-\d{3}$/.test(ref)))]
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
  const refs = [...(item.related ?? []), ...(item.relations ?? []).map((relation) => relation.target), ...(item.appliesTo ?? []).filter((value) => /^[A-Z]{2,4}-\d{3}$/.test(value))]
  return refs.filter((ref) => !known.has(ref))
}

type RowSelection = {
  ids: Set<string>
  has: (id: string) => boolean
  toggle: (id: string) => void
  set: (ids: string[]) => void
  clear: () => void
}

function useRowSelection(items: BoardItem[]): RowSelection {
  const [raw, setRaw] = useState<Set<string>>(() => new Set())
  const known = new Set(items.map((item) => item.id))
  const ids = new Set([...raw].filter((id) => known.has(id)))
  return {
    ids,
    has: (id) => ids.has(id),
    toggle: (id) =>
      setRaw((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    set: (next) => setRaw(new Set(next)),
    clear: () => setRaw(new Set()),
  }
}

function HeaderCheckbox({ selection, ids, label }: { selection: RowSelection; ids: string[]; label: string }) {
  const all = ids.length > 0 && ids.every((id) => selection.has(id))
  const some = ids.some((id) => selection.has(id))
  return (
    <label className="flex h-11 min-w-11 cursor-pointer items-center">
      <span className="flex size-11 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        className={checkboxClass}
        aria-label={label}
        checked={all}
        disabled={ids.length === 0}
        ref={(element) => {
          if (element) element.indeterminate = some && !all
        }}
        onChange={() => (all ? selection.clear() : selection.set(ids))}
      />
      </span>
      {/* Only visible when the table is shown as cards and this checkbox stands alone. */}
      <span className="stack-only text-sm font-normal text-gray-900" aria-hidden="true">
        {all ? 'Quitar selección' : 'Seleccionar todas'}
      </span>
    </label>
  )
}

function RowCheckbox({ selection, id }: { selection: RowSelection; id: string }) {
  return (
    <label className="flex size-11 cursor-pointer items-center justify-center" onClick={(event) => event.stopPropagation()}>
      <input type="checkbox" className={checkboxClass} aria-label={`Seleccionar ${id}`} checked={selection.has(id)} onChange={() => selection.toggle(id)} />
    </label>
  )
}

function SendBackStrip({
  selection,
  items,
  noun,
  actions,
}: {
  selection: RowSelection
  items: BoardItem[]
  noun: [string, string]
  actions: RowActions
}) {
  if (selection.ids.size === 0) return null
  const confirmed = items.filter((item) => selection.has(item.id) && item.status === 'confirmado').map((item) => item.id)
  return (
    <div className="-mx-4 mb-2">
      <SelectionStrip
        actions={
          <>
            <button type="button" className={button44} onClick={selection.clear}>
              Quitar selección
            </button>
            <button
              type="button"
              className={button44}
              disabled={actions.busy || confirmed.length === 0}
              title={confirmed.length === 0 ? 'Solo lo confirmado vuelve a revisión' : undefined}
              onClick={() => {
                void actions.onSendBack(confirmed).then((ok) => {
                  if (ok) selection.clear()
                })
              }}
            >
              <SquareCheck size={16} />
              Volver a revisión
            </button>
          </>
        }
      >
        {selection.ids.size} {selection.ids.size === 1 ? noun[0] : noun[1]}
      </SelectionStrip>
    </div>
  )
}

function ItemRowMenu({ item, actions }: { item: BoardItem; actions: RowActions }) {
  return (
    <RowMenu
      label={`Acciones de ${item.id}`}
      entries={[
        { label: 'Abrir ficha', onSelect: () => actions.onOpenItem(item.id) },
        { label: 'Editar', onSelect: () => actions.onEdit(item.id) },
        'separator',
        item.status === 'confirmado'
          ? { label: 'Volver a revisión', icon: <SquareCheck size={16} />, disabled: actions.busy, onSelect: () => void actions.onSendBack([item.id]) }
          : { label: 'Revisar', icon: <SquareCheck size={16} />, onSelect: () => actions.onReview(item.id) },
      ]}
    />
  )
}
