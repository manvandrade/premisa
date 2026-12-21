import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { IdPill, SeverityTag, StatusTag } from '@/components/item-badges'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown, CircleAlert, Copy, ExternalLink, GitCommitHorizontal, GitMerge, ListChecks, Search, SquareCheck, X, type LucideIcon } from 'lucide-react'
import { DecisionDiagram } from '@/components/decision-diagram'
import { PreviewRow, PreviewSection } from '@/components/fitted-preview'
import { LayerStack } from '@/components/layer-stack'
import { EntityDiagram } from '@/components/entity-diagram'
import { ENTITY_WIDTH, layoutEntities } from '@/lib/entity-layout'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  scopeText,
  severityNotice,
  type AttentionRow,
} from '@/lib/attention'
import { confirmedOverlaps, sameLineGroups } from '../../core/review-checks'
import { nextPendingId, reviewKeyAction } from '@/lib/review-keys'
import { AmberNotice, Segmented, SelectionStrip } from '@/components/controls'
import { RowMenu } from '@/components/row-menu'
import { cardinalityLabel, missingContext } from '@/lib/format'
import type { BoardData, BoardItem, ItemType, RejectedItem } from '@/lib/types'
import { diagramPalette } from '@/lib/theme'
import { defaultRegistry } from '../../core/adapters'
import { adaptersForItem, configuredDestinations } from '../../core/export-registry'
import { configPath, itemPath, PROJECT_DIR } from '../../core/paths'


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
  const overlaps = confirmedOverlaps(data.items)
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

  // A type filter is a new view of Revisión: start at the top of the page and of the list.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (listRef.current) listRef.current.scrollTop = 0
  }, [tab])

  // Keep the selected row visible inside the list only. scrollIntoView would also move the page.
  useLayoutEffect(() => {
    if (!selected || !listRef.current) return
    revealRowInList(listRef.current, selected.id)
  }, [selected?.id, tab])

  useEffect(() => {
    function onResize() {
      const id = selected?.id
      if (!id || !listRef.current) return
      revealRowInList(listRef.current, id)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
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
    <div className="@container">
      <div className="flex flex-col @4xl:h-[calc(100dvh-6.375rem)]">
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
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="touch" disabled={busy}>
                  Descartar todo
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Descartar los {proposedRows.length} ítems propuestos?</AlertDialogTitle>
                  <AlertDialogDescription>Podrás deshacerlo durante unos segundos.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void bulk(proposedRows.map((row) => row.id), 'discard')}>Descartar todo</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button size="touch" disabled={busy} onClick={() => void bulk(proposedRows.map((row) => row.id), 'confirm')}>
              <Check size={16} />
              {pendingId === '*' ? 'Guardando…' : `Confirmar ${proposedRows.length}`}
            </Button>
          </div>
        ) : null}
      </div>
      {confirmError ? (
        <p role="alert" className="mt-3 text-sm text-alert-error-text">
          {confirmError}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Filtrar por tipo" value={tab} options={tabs} onChange={setTab} />
        <div className="relative w-full sm:w-80">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" aria-hidden />
          <Input
            type="search"
            aria-label="Filtrar por texto o ID"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar por texto o ID"
            className="h-11 bg-white pl-9"
          />
        </div>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 gap-4 @4xl:grid-cols-[minmax(16rem,27.5rem)_minmax(22rem,1fr)] @4xl:grid-rows-[minmax(0,1fr)]">
        <Card asChild className="order-2 flex min-h-0 min-w-0 flex-col overflow-hidden max-h-[70vh] @4xl:order-1 @4xl:max-h-none"><section aria-label="Ítems por revisar">
          <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2">
            <Label className="flex-1 cursor-pointer gap-3">
              <Checkbox
                checked={allChecked ? true : checkedRows.length > 0 ? 'indeterminate' : false}
                disabled={visibleSelectable.length === 0}
                onCheckedChange={() => setChecked(allChecked ? new Set() : new Set(visibleSelectable.map((row) => row.id)))}
              />
              <span aria-live="polite">
                {checkedRows.length > 0 ? `${checkedRows.length} ${checkedRows.length === 1 ? 'seleccionado' : 'seleccionados'}` : 'Seleccionar todo'}
              </span>
            </Label>
            {checkedRows.length > 0 ? (
              <div className="flex gap-2">
                <Button variant="outline" size="touch" disabled={busy} onClick={() => void bulk(checkedRows.map((row) => row.id), 'discard')}>
                  Descartar
                </Button>
                {checkedProposed.length > 0 ? (
                  <Button size="touch" disabled={busy} onClick={() => void bulk(checkedProposed, 'confirm')}>
                    Confirmar {checkedProposed.length}
                  </Button>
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
                    <Button variant="ghost" className="-ml-2 h-11 px-2 hover:bg-transparent" onClick={() => toggleGroup(key)} aria-expanded={!isCollapsed}>
                      <ChevronDown size={16} className={`text-gray-500 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} aria-hidden />
                      {groupLabel}
                      <span className="font-normal text-gray-400">{group.rows.length}</span>
                    </Button>
                    {groupProposed.length > 0 ? (
                      <Button variant="link" className="h-11 px-1 text-gray-900 underline" disabled={busy} onClick={() => void bulk(groupProposed, 'confirm')}>
                        Confirmar {groupProposed.length}
                      </Button>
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
                          <Checkbox
                            aria-label={`Seleccionar ${row.id}`}
                            checked={checked.has(row.id)}
                            disabled={!row.item}
                            onCheckedChange={() => toggle(row.id)}
                          />
                          <Button
                            variant="surface"
                            size="auto"
                            aria-current={selected?.id === row.id ? 'true' : undefined}
                            className="min-h-11 min-w-0 flex-1 shrink gap-2.5 rounded-none"
                            onClick={() => {
                              onSelect(row.id)
                              // When list and detail are stacked, bring the detail into view.
                              requestAnimationFrame(() => {
                                const detail = document.getElementById('review-detail')
                                const list = listRef.current
                                if (!detail || !list) return
                                if (Math.abs(detail.getBoundingClientRect().top - list.getBoundingClientRect().top) > 8) {
                                  detail.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                }
                              })
                            }}
                          >
                            <IdPill id={row.id} />
                            <span className="min-w-0 flex-1 truncate text-gray-900">{row.title}</span>
                            {row.tone === 'error' ? (
                              <span className="shrink-0 text-xs font-medium text-status-error-text">error :{row.line}</span>
                            ) : (
                              <span className="shrink-0 font-mono text-xs text-gray-400 tabular-nums">:{row.line}</span>
                            )}
                          </Button>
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
        </section></Card>

        {selected ? (
          <ReviewDetail
            data={data}
            row={selected}
            position={index + 1}
            total={ordered.length}
            siblings={(sameLine[selected.id] ?? []).filter((id) => !kept.has(pairKey(selected.id, id)))}
            overlaps={overlaps[selected.id] ?? []}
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
          <Card asChild className="order-1 p-6 text-sm text-gray-500 @4xl:order-2"><p>
            {rows.length === 0 ? 'No hay ítems por revisar. Los propuestos y los archivos con error aparecen acá.' : 'Ningún ítem coincide con este filtro.'}
          </p></Card>
        )}
      </div>
      </div>
    </div>
  )
}

function pairKey(left: string, right: string): string {
  return [left, right].sort().join('|')
}

/** Scroll the list so the row is visible, without moving the page. */
function revealRowInList(list: HTMLElement, id: string) {
  const row = list.querySelector<HTMLElement>(`[data-row="${id}"]`)
  if (!row) return
  const listRect = list.getBoundingClientRect()
  const rowRect = row.getBoundingClientRect()
  if (rowRect.top < listRect.top) list.scrollTop -= listRect.top - rowRect.top
  else if (rowRect.bottom > listRect.bottom) list.scrollTop += rowRect.bottom - listRect.bottom
}

const kindLabel: Record<string, string> = { capa: 'Capa', patron: 'Patrón' }

/**
 * Soft crossfade when `key` changes, without remounting: focus stays on the
 * button that moved to the next item.
 */
function useCrossfade<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const element = ref.current
    if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    element.animate(
      [
        { opacity: 0.35, transform: 'translateY(3px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }, [key])
  return ref
}

function ReviewDetail({
  data,
  row,
  position,
  total,
  siblings,
  overlaps,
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
  overlaps: string[]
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
  const detailRef = useCrossfade<HTMLElement>(row.id)
  const referenceLabel =
    refs.length === 0
      ? 'Las referencias existen'
      : missing.length === 0
        ? `Referencias a ${joinSpanish(refs)} existen`
        : `Falta ${joinSpanish(missing)}`
  return (
    <Card asChild className="@container order-1 min-h-0 min-w-0 scroll-mt-32 overflow-y-auto p-4 sm:p-5 @4xl:order-2"><article ref={detailRef} id="review-detail" aria-label={`Detalle de ${row.id}`}>
      <header>
        {/* Same layout for every item: meta and navigation on one row, title below, actions after. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
            <IdPill id={row.id} />
            <span className="min-w-0 break-words">{row.kind}</span>
            <StatusTag tone={row.tone} />
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="mr-1 font-mono text-xs whitespace-nowrap text-gray-500 tabular-nums" aria-live="polite">
              {position} de {total}
            </span>
            <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="Ítem anterior (K)" disabled={!onPrevious} onClick={onPrevious}>
              <ArrowUp size={16} />
            </Button>
            <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="Ítem siguiente (J)" disabled={!onNext} onClick={onNext}>
              <ArrowDown size={16} />
            </Button>
          </div>
        </div>
        <h2 className="mt-3 text-lg leading-snug font-semibold tracking-tight break-words text-gray-900 @xl:text-xl">{row.title}</h2>
        {item ? (
          <div className="mt-4 grid grid-cols-2 gap-2 @md:flex @md:flex-wrap @md:justify-end">
            {actions.discard ? (
              <Button variant="outline" size="touch" disabled={busy} onClick={onDiscard}>
                Descartar
              </Button>
            ) : null}
            {actions.edit ? (
              <Button variant="outline" size="touch" onClick={onEdit}>
                Editar
              </Button>
            ) : null}
            {actions.confirm ? (
              <Button size="touch" className="col-span-2 -order-1 justify-center @md:order-none" disabled={busy} onClick={onConfirm}>
                <Check size={16} />
                {confirming ? 'Confirmando…' : 'Confirmar y seguir'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>

      {row.tone === 'error' ? (
        <Alert variant="error" className="mt-4 px-3 py-2">
          <AlertDescription>
            {row.message} · línea {row.line}
          </AlertDescription>
        </Alert>
      ) : item ? (
        <>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-gray-100 px-3 py-2.5 text-sm text-gray-700">
            <li className="inline-flex items-center gap-1.5"><Check size={14} /> Formato válido</li>
            <li className="inline-flex items-center gap-1.5">
              {duplicateTitle(data, item) ? <X size={14} className="text-status-error" /> : <Check size={14} />}
              {duplicateTitle(data, item) ? 'Hay un duplicado parecido' : 'Sin duplicados parecidos'}
            </li>
            <li className="inline-flex items-center gap-1.5">
              {missing.length === 0 ? <Check size={14} /> : <X size={14} className="text-status-error" />}
              {referenceLabel}
            </li>
          </ul>

          {item.status === 'propuesto' && overlaps.length > 0 ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>
                <p className="font-semibold">
                  {item.type === 'BR'
                    ? 'Ya hay reglas confirmadas en el mismo alcance — revisa que no haya contradicción antes de confirmar'
                    : 'Ya hay ítems confirmados en el mismo alcance — revisa que no haya contradicción antes de confirmar'}
                </p>
                <ul className="mt-3 space-y-3">
                  {overlaps.map((id) => {
                    const confirmed = data.items.find((entry) => entry.id === id)
                    if (!confirmed) return null
                    return (
                      <li key={id} className="min-w-0">
                        <Button
                          variant="link"
                          size="auto"
                          className="h-auto min-w-0 justify-start px-0 font-mono text-[13px] font-medium text-gray-900"
                          onClick={() => onOpenItem(id)}
                        >
                          {id}
                        </Button>
                        {item.type === 'BR' && confirmed.when && confirmed.then ? (
                          <div className="mt-1.5 grid min-w-0 gap-2 @md:grid-cols-2">
                            <p className="min-w-0 break-words">
                              <span className="text-gray-500">Si </span>
                              {confirmed.when}
                            </p>
                            <p className="min-w-0 break-words">
                              <span className="text-gray-500">Entonces </span>
                              {confirmed.then}
                            </p>
                          </div>
                        ) : (
                          <p className="mt-1 min-w-0 break-words text-gray-700">{confirmed.title}</p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </AmberNotice>
            </div>
          ) : null}

          {item.reviewNote ? (
            <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
              <p className="font-medium text-gray-900">Volvió a revisión</p>
              <p className="mt-0.5 whitespace-pre-line text-gray-600">{item.reviewNote}</p>
            </div>
          ) : null}

          {severityNotice(item) ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>{severityNotice(item)}</AmberNotice>
            </div>
          ) : null}

          {siblings.length > 0 ? (
            <div className="mt-4">
              <AmberNotice
                icon={<CircleAlert size={18} />}
                actions={
                  <>
                    <Button variant="outline" size="touch" onClick={() => onKeepApart(siblings)}>
                      Mantener separadas
                    </Button>
                    <Button
                      variant="outline" size="touch"
                      disabled={busy}
                      title={`Se queda ${row.id} y se descarta ${joinSpanish(siblings)}`}
                      onClick={() => onMerge(siblings)}
                    >
                      Unir
                    </Button>
                  </>
                }
              >
                <span className="font-semibold">{joinSpanish([row.id, ...siblings])} salen de la misma línea.</span> ¿Son una sola regla?
              </AmberNotice>
            </div>
          ) : null}

          <div className="mt-5 text-sm">
            <SeverityDetail item={item} />
            <Detail label="Alcance" value={scopeText(item.scope)} />
            <Detail label="Origen" value={item.origin} />
            <Detail label="Definición" value={item.definition} />
            <Detail label="Decisión" value={item.decision} />
            <Detail label="Por qué" value={item.reason} />
            <Detail label="Descartada" value={item.rejectedAlternative} />
            <Detail label="Capa" value={item.layer} />
            <Detail label="Clase" value={item.kind ? kindLabel[item.kind] : undefined} />
            {item.stance ? (
              <div className={detailRowClass}>
                <span className="text-gray-400">Postura</span>
                <StanceTag stance={item.stance} />
              </div>
            ) : null}
            <Detail label="Flujo" value={item.flow ? `${item.flow}${item.order !== undefined ? ` · ${item.order}` : ''}` : undefined} />
            <Detail label="Comando" value={item.command} />
            <div className={detailRowClass}>
              <span className="text-gray-400">Archivo</span>
              <Button variant="link" size="auto" className="min-w-0 justify-start font-mono text-[13px] font-normal break-all text-gray-700" onClick={() => onOpenItem(item.id)}>
                {itemPath(item.id)}
              </Button>
            </div>
          </div>

          {item.fields ? <FieldTable item={item} /> : null}
          {item.when && item.then ? (
            <div className="mt-4 grid min-w-0 gap-3 @md:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">Si</p>
                <p className="mt-1 font-medium break-words">{item.when}</p>
              </div>
              <div className="min-w-0 rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">Entonces</p>
                <p className="mt-1 font-medium break-words">{item.then}</p>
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
    </article></Card>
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
      <Card asChild className="p-4"><section>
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
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={rows.map((item) => item.id)} label="Seleccionar todas las reglas" /></TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">ID</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Si</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Entonces</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Flujo</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Estado</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">Acciones</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="p-0 whitespace-normal py-3 text-gray-500">
                  Ninguna regla coincide con este filtro.
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3 pr-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label="Si" className="p-0 whitespace-normal py-3 pr-3">{item.when}</TableCell>
                <TableCell data-label="Entonces" className="p-0 whitespace-normal py-3 pr-3">{item.then}</TableCell>
                <TableCell data-label="Flujo" className="p-0 whitespace-normal py-3 pr-3 text-xs whitespace-nowrap text-gray-500">{item.flow ? `${item.flow} · paso ${item.order ?? '?'}` : 'Sin flujo'}</TableCell>
                <TableCell data-label="Estado" className="p-0 whitespace-normal py-3"><ItemStatus item={item} /></TableCell>
                <TableCell data-cell="menu" className="p-0 whitespace-normal py-1 text-right"><ItemRowMenu item={item} actions={actions} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section></Card>
      <Card asChild className="p-4"><section>
        <DecisionDiagram items={items} onOpenItem={onOpenItem} />
      </section></Card>
    </>
  )
}

function ArchitectureView({ data, items, actions }: { data: BoardData; items: BoardItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const patterns = items.filter((item) => item.kind === 'patron' || item.stance)
  const selection = useRowSelection(patterns)
  return (
    <>
      <Card asChild className="p-4"><section>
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
      </section></Card>
      <Card asChild className="p-4"><section>
        <h2 className="mb-3 font-semibold">Patrones</h2>
        {patterns.length === 0 ? <p className="text-sm text-gray-500">Todavía no hay patrones.</p> : null}
        {patterns.length > 0 ? (
        <>
        <SendBackStrip selection={selection} items={patterns} noun={['patrón seleccionado', 'patrones seleccionados']} actions={actions} />
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={patterns.map((item) => item.id)} label="Seleccionar todos los patrones" /></TableHead>
              <TableHead className="h-auto px-0 text-inherit w-24 pr-4 pb-2 font-medium">ID</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-28 pr-4 pb-2 font-medium">Postura</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-[34%] pr-6 pb-2 font-medium">Patrón</TableHead>
              <TableHead className="h-auto px-0 text-inherit pr-6 pb-2 font-medium">Por qué</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-28 pr-2 pb-2 font-medium">Estado</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">Acciones</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patterns.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1 align-middle"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3.5 pr-4 align-middle whitespace-nowrap"><IdPill id={item.id} /></TableCell>
                <TableCell data-label="Postura" className="p-0 whitespace-normal py-3.5 pr-4 align-middle whitespace-nowrap">
                  <StanceTag stance={item.stance === 'evitar' ? 'evitar' : 'usar'} />
                </TableCell>
                <TableCell data-label="Patrón" className="p-0 whitespace-normal py-3.5 pr-6 align-middle leading-5 font-medium text-gray-900">{item.title}</TableCell>
                <TableCell data-label="Por qué" className="p-0 whitespace-normal py-3.5 pr-6 align-middle leading-5 text-gray-500">
                  {item.body ? <span className="line-clamp-2" title={plainBody(item.body)}><InlineMarkdown text={item.body} /></span> : '—'}
                </TableCell>
                <TableCell data-label="Estado" className="p-0 whitespace-normal py-3.5 pr-2 align-middle whitespace-nowrap"><ItemStatus item={item} /></TableCell>
                <TableCell data-cell="menu" className="p-0 whitespace-normal py-1 text-right align-middle"><ItemRowMenu item={item} actions={actions} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </>
        ) : null}
      </section></Card>
    </>
  )
}

/** Item bodies are markdown: drop list dashes and bold marks, keep `code` as code. */
function InlineMarkdown({ text }: { text: string }) {
  const parts = plainBody(text, true).split(/(`[^`]+`)/)
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
          <code key={index} className="rounded bg-gray-100 px-1 py-px font-mono text-[12px] text-gray-700">
            {part.slice(1, -1)}
          </code>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  )
}

function plainBody(text: string, keepCode = false): string {
  const clean = text
    .split('\n')
    .map((line) => line.replace(/^\s*[-*]\s+/, ''))
    .join(' ')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return keepCode ? clean : clean.replace(/`([^`]+)`/g, '$1')
}

function EntityView({ items, actions }: { items: BoardItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const [selectedId, setSelectedId] = useState(
    items.find((item) => item.status === 'confirmado' && item.fields?.some((field) => field.rule))?.id ?? items[0]?.id ?? '',
  )
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  return (
    <>
      <Card asChild className="p-4"><section>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">Entidades y relaciones</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">Exportar</span>
            <Button variant="outline" size="xs" onClick={() => downloadText('entidades.svg', entitySvg(items), 'image/svg+xml')}>
              SVG
            </Button>
            <Button variant="outline" size="xs" onClick={() => void downloadSvgPng('entidades.png', entitySvg(items))}>
              PNG
            </Button>
            <Button variant="outline" size="xs" onClick={() => downloadText('entidades.mmd', entityMermaid(items), 'text/plain')}>
              Mermaid
            </Button>
          </div>
        </header>
        <EntityDiagram items={items} selectedId={selected?.id ?? ''} onSelect={setSelectedId} />
      </section></Card>
      {selected ? (
        <Card asChild className="p-4"><section>
          <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2">
              <IdPill id={selected.id} />
              <span className="font-semibold">{selected.title}</span>
              <ItemStatus item={selected} />
            </p>
            <span className="flex flex-wrap items-center gap-3">
              <Button variant="link" className="h-11 px-1 text-gray-900 underline" onClick={() => onOpenItem(selected.id)}>
                Abrir ficha
              </Button>
              {selected.status === 'confirmado' ? (
                <Button variant="outline" size="touch" disabled={actions.busy} onClick={() => void actions.onSendBack([selected.id])}>
                  <SquareCheck size={16} />
                  Volver a revisión
                </Button>
              ) : (
                <Button variant="outline" size="touch" onClick={() => actions.onReview(selected.id)}>
                  Revisar
                </Button>
              )}
            </span>
          </header>
          <FieldTable item={selected} />
          <p className="mt-3 text-xs text-gray-400">Fuente: {PROJECT_DIR}/{selected.source.replace('#L', ':')}</p>
        </section></Card>
      ) : null}
    </>
  )
}

/** Rows shown in a stacked column before "Ver las N reglas". */
const PIPELINE_PREVIEW = 4

/**
 * One moment of the pipeline. Side by side, the three columns share one capped height and
 * scroll inside, with a fade while rows are hidden below. Stacked, each column shows its first
 * rows and a button for the rest, so a long column never pushes the next one off screen.
 */
function PipelineColumn({ moment, items, onOpenItem }: { moment: string; items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false)
  const [fade, setFade] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const hidden = expanded ? 0 : Math.max(0, items.length - PIPELINE_PREVIEW)

  useEffect(() => {
    const element = body.current
    if (!element) return
    const measure = () =>
      setFade(element.scrollHeight > element.clientHeight + 1 && element.scrollTop + element.clientHeight < element.scrollHeight - 4)
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    return () => {
      element.removeEventListener('scroll', measure)
      observer?.disconnect()
    }
  }, [items.length])

  return (
    <PreviewSection
      icon={pipelineIcon[moment] ?? ListChecks}
      label={momentTitle[moment] ?? moment}
      hint={momentHint[moment]}
      count={items.length}
      className="relative @3xl:flex-1 @3xl:basis-0"
      bodyRef={body}
      bodyClassName="@3xl:max-h-[26rem] @3xl:overflow-y-auto @3xl:overscroll-contain"
      after={
        <>
          {fade ? (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-12 rounded-b-xl bg-gradient-to-t from-white to-transparent @3xl:block"
              aria-hidden="true"
            />
          ) : null}
          {items.length > PIPELINE_PREVIEW ? (
            <Button
              variant="ghost"
              size="auto"
              className="w-full gap-1 rounded-none border-t border-gray-100 px-3 py-2.5 text-[13px] text-gray-700 hover:bg-gray-50 active:scale-100 @3xl:hidden"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Mostrar menos' : `Ver ${hidden === 1 ? 'otra regla' : `las ${items.length} reglas`}`}
              <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} aria-hidden="true" />
            </Button>
          ) : null}
        </>
      }
    >
      {items.length === 0 ? <li className="px-3 py-2.5 text-[13px] text-gray-400">Sin reglas en este momento.</li> : null}
      {items.map((item, index) => (
        <PreviewRow
          key={item.id}
          id={item.id}
          proposed={item.status === 'propuesto'}
          title={item.title}
          label={item.title}
          detail={item.command}
          onOpen={() => onOpenItem(item.id)}
          // Collapsed stacked columns hide the extra rows; side by side they are always there.
          className={!expanded && index >= PIPELINE_PREVIEW ? 'hidden @3xl:block' : ''}
        />
      ))}
    </PreviewSection>
  )
}

const pipelineIcon: Record<string, LucideIcon> = {
  commit: GitCommitHorizontal,
  tarea: ListChecks,
  merge: GitMerge,
}

function QualityView({ items, rejected, actions }: { items: BoardItem[]; rejected: RejectedItem[]; actions: RowActions }) {
  const { onOpenItem } = actions
  const selection = useRowSelection(items)
  const moments = ['commit', 'tarea', 'merge']
  return (
    <>
      {rejected.map((item) => (
        <Alert key={item.id} variant="error" className="flex flex-wrap items-center justify-between gap-3 rounded-xl">
          <span>{item.id} {item.title} no se puede leer: en la línea {item.line}, when: {item.message}</span>
          <Button variant="outline" onClick={() => onOpenItem(item.id)}>Abrir archivo</Button>
        </Alert>
      ))}
      <Card asChild className="p-4"><section>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">Pipeline</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">Exportar</span>
            <Button variant="outline" size="xs" onClick={() => downloadText('pipeline.svg', pipelineSvg(items), 'image/svg+xml')}>
              SVG
            </Button>
            <Button variant="outline" size="xs" onClick={() => void downloadPipelinePng(items)}>
              PNG
            </Button>
            <Button variant="outline" size="xs" onClick={() => downloadText('pipeline.mmd', pipelineMermaid(items), 'text/plain')}>
              Mermaid
            </Button>
          </div>
        </header>
        {/* Width of the card, not the window, decides the layout: side by side from 48rem. */}
        <div className="@container">
          <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-stretch">
            {moments.map((moment, index) => (
              <Fragment key={moment}>
                {index > 0 ? (
                  <ArrowRight size={16} className="shrink-0 rotate-90 self-center text-gray-400 @3xl:rotate-0" aria-hidden="true" />
                ) : null}
                <PipelineColumn moment={moment} items={items.filter((item) => item.when === moment)} onOpenItem={onOpenItem} />
              </Fragment>
            ))}
          </div>
        </div>
      </section></Card>
      <Card asChild className="p-4"><section>
        <h2 className="mb-3 font-semibold">Comandos</h2>
        <SendBackStrip selection={selection} items={items} noun={['regla seleccionada', 'reglas seleccionadas']} actions={actions} />
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={items.map((item) => item.id)} label="Seleccionar todos los comandos" /></TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">ID</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Regla</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Comando</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Momento</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">Estado</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">Acciones</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && rejected.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="p-0 whitespace-normal py-3 text-gray-500">
                  Todavía no hay reglas de calidad.
                </TableCell>
              </TableRow>
            ) : null}
            {items.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label="Regla" className="p-0 whitespace-normal py-3">{item.title}</TableCell>
                <TableCell data-label="Comando" className="p-0 whitespace-normal py-3 font-mono text-xs">{item.command}</TableCell>
                <TableCell data-label="Momento" className="p-0 whitespace-normal py-3">{item.when ? momentTitle[item.when] : '—'}</TableCell>
                <TableCell data-label="Estado" className="p-0 whitespace-normal py-3"><ItemStatus item={item} /></TableCell>
                <TableCell data-cell="menu" className="p-0 whitespace-normal py-1 text-right"><ItemRowMenu item={item} actions={actions} /></TableCell>
              </TableRow>
            ))}
            {rejected.map((item) => (
              <TableRow key={item.id} className="border-gray-100 hover:bg-transparent">
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1" />
                <TableCell className="p-0 whitespace-normal py-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label="Regla" className="p-0 whitespace-normal py-3">{item.title}</TableCell>
                <TableCell data-label="Comando" className="p-0 whitespace-normal py-3 font-mono text-xs">{item.command ?? '—'}</TableCell>
                <TableCell data-label="Momento" className="p-0 whitespace-normal py-3">—</TableCell>
                <TableCell data-label="Estado" className="p-0 whitespace-normal py-3"><StatusTag tone="error" /></TableCell>
                <TableCell className="p-0 whitespace-normal py-1" />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section></Card>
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
  const c = diagramPalette()
  const width = 300
  const height = 150
  const gap = 48
  const boxes = rows
    .map((row, index) => {
      const x = index * (width + gap)
      const rules = row.rules
        .map(
          (rule, ruleIndex) =>
            `<text x="${x + 16}" y="${78 + ruleIndex * 36}" font-size="12" fill="${c.subtle}">${escapeXml(rule.id)}</text><text x="${x + 16}" y="${96 + ruleIndex * 36}" font-size="14" font-weight="600" fill="${c.text}">${escapeXml(rule.title)}</text><text x="${x + 16}" y="${114 + ruleIndex * 36}" font-size="12" fill="${c.label}">${escapeXml(rule.command ?? '')}</text>`,
        )
        .join('')
      const arrow =
        index < rows.length - 1
          ? `<text x="${x + width + 16}" y="84" font-size="18" fill="${c.label}">→</text>`
          : ''
      return `<rect x="${x}" y="8" width="${width}" height="${height}" rx="12" fill="${c.fill}"/><text x="${x + 16}" y="36" font-size="16" font-weight="600" fill="${c.text}">${escapeXml(row.title)}</text><text x="${x + 16}" y="56" font-size="12" fill="${c.label}">${escapeXml(row.hint)}</text>${rules}${arrow}`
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
  const c = diagramPalette()
  const margin = 16
  const lines = layout.edges
    .map((edge) => {
      const path = edge.points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x + margin} ${point.y + margin}`).join(' ')
      const x = edge.labelX + margin
      const y = edge.labelY + margin
      return `<path d="${path}" fill="none" stroke="${c.edge}" stroke-width="1.25" marker-end="url(#arrow)"/><rect x="${x - 18}" y="${y - 10}" width="36" height="20" rx="4" fill="${c.surface}"/><text x="${x}" y="${y + 4}" font-size="12" fill="${c.label}" text-anchor="middle">${escapeXml(edge.label)}</text>`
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
            `<text x="${x + 16}" y="${y + 64 + fieldIndex * 26}" font-size="13" fill="${c.text}">${escapeXml(field.name)}</text><text x="${x + ENTITY_WIDTH - 16}" y="${y + 64 + fieldIndex * 26}" font-size="13" fill="${c.label}" text-anchor="end">${escapeXml(field.type)}</text>`,
        )
        .join('')
      const stroke = proposed ? c.proposedBorder : c.border
      const fill = proposed ? c.proposedFill : c.surface
      const dash = proposed ? ' stroke-dasharray="4 3"' : ''
      return `<rect x="${x}" y="${y}" width="${ENTITY_WIDTH}" height="${node.height}" rx="12" fill="${fill}" stroke="${stroke}"${dash}/><text x="${x + 16}" y="${y + 30}" font-size="12" fill="${c.subtle}">${escapeXml(node.item.id)}</text><text x="${x + 72}" y="${y + 30}" font-size="14" font-weight="600" fill="${c.text}">${escapeXml(node.item.title)}</text>${fields}`
    })
    .join('')
  const width = layout.width + margin * 2
  const height = layout.height + margin * 2
  const marker = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="${c.label}"/></marker></defs>'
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

/** Enabled files this item is written to (by type and severity), in destination order. */
function exportTargets(data: BoardData, item: BoardItem): string[] {
  const destinations = configuredDestinations({ destinations: data.destinations }, defaultRegistry)
  return adaptersForItem(defaultRegistry, destinations, item).map((adapter) => adapter.path)
}

/** Generated files that cite this id inside their premisa block today. */
function generatedFilesWith(data: BoardData, id: string): string[] {
  const byDoc = data.exports?.byDoc
  if (!byDoc) return []
  return defaultRegistry.adapters.filter((adapter) => byDoc[adapter.id]?.cited.includes(id)).map((adapter) => adapter.path)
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
        <BackButton onClick={onBack}>Volver</BackButton>
        <h1 className="mt-5 text-2xl font-semibold break-words sm:text-[28px]">{rejected.title}</h1>
        <Alert variant="error" className="mt-3 px-3 py-2">
          <AlertDescription>
            {rejected.id} no se puede leer: en la línea {rejected.line}, {rejected.field}: {rejected.message}
          </AlertDescription>
        </Alert>
      </div>
    )
  }
  if (!item) return <p className="text-sm text-gray-500">Ese ítem no está en el contexto.</p>
  return (
    <div>
      <BackButton onClick={onBack}>{typeTitle[item.type]}</BackButton>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <IdPill id={item.id} />
            <ItemStatus item={item} />
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight break-words sm:text-[28px]">{item.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="touch" onClick={onEdit}>
            Editar
          </Button>
          {item.type === 'BR' || item.type === 'DT' ? (
            <Button variant="outline" size="touch" onClick={() => onOpenType(item.type)}>
              Ver en el diagrama
            </Button>
          ) : null}
          {item.status === 'confirmado' ? (
            <Button
              variant="outline" size="touch" className={`${sendingBack ? 'border-gray-900' : ''}`}
              aria-expanded={sendingBack}
              aria-controls="send-back-panel"
              onClick={() => setSendingBack((value) => !value)}
            >
              <SquareCheck size={16} />
              Volver a revisión
            </Button>
          ) : (
            <Button variant="outline" size="touch" onClick={() => onReview(item.id)}>
              <SquareCheck size={16} />
              Revisar
            </Button>
          )}
        </div>
      </div>

      {sendingBack && item.status === 'confirmado' ? (
        <Card asChild className="mt-5 border-gray-900 p-6"><section id="send-back-panel" aria-labelledby="send-back-title">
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
          <Label className="mt-4 font-normal text-gray-900" htmlFor="review-note">
            Motivo (opcional)
          </Label>
          <Textarea
            id="review-note"
            ref={noteRef}
            value={note}
            maxLength={2000}
            rows={3}
            placeholder="Ej.: la regla cambió con el nuevo plan de membresías"
            className="mt-2 min-h-0 resize-y bg-white"
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSendingBack(false)
            }}
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="touch" onClick={() => setSendingBack(false)}>
              Cancelar
            </Button>
            <Button
              size="touch"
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
            </Button>
          </div>
        </section></Card>
      ) : null}
      <div className="@container mt-5 min-w-0">
      <div className="grid min-w-0 items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(16rem,280px)]">
        <div className="@container min-w-0 space-y-4">
          {item.when ? (
            <div className="grid min-w-0 gap-3 @md:grid-cols-2">
              <Card className="min-w-0 p-4"><p className="text-xs text-gray-400">Si</p><p className="mt-1 text-lg font-medium break-words">{item.when}</p></Card>
              <Card className="min-w-0 p-4"><p className="text-xs text-gray-400">Entonces</p><p className="mt-1 text-lg font-medium break-words">{item.then}</p></Card>
            </div>
          ) : null}
          <Card asChild className="@container min-w-0 p-4 text-sm"><section>
            <h2 className="mb-3 font-semibold">Detalles</h2>
            <SeverityDetail item={item} />
            <Detail label="Alcance" value={scopeText(item.scope)} />
            <Detail label="Origen" value={item.origin} />
            <Detail label="Definición" value={item.definition} />
            <Detail label="Decisión" value={item.decision} />
            <Detail label="Por qué" value={item.reason} />
            <Detail label="Descartada" value={item.rejectedAlternative} />
            <Detail label="Flujo" value={item.flow ? `${item.flow}${item.order ? ` · paso ${item.order}` : ''}` : undefined} />
            <Detail label="Capa" value={item.layer} />
            {item.stance ? (
              <div className={detailRowClass}>
                <span className="text-gray-400">Postura</span>
                <StanceTag stance={item.stance} />
              </div>
            ) : null}
            <Detail label="Comando" value={item.command} />
            <Detail label="Aplica a" value={item.appliesTo?.join(', ')} />
            <Detail label="Fuente" value={item.sourcePreview ? `${PROJECT_DIR}/${item.sourcePreview.file}:${item.sourcePreview.focus}` : item.source} />
            <Detail label="Archivo" value={itemPath(item.id)} />
            <Detail label="Motivo de revisión" value={item.status === 'propuesto' ? item.reviewNote : undefined} />
            <Detail
              label="Se exporta a"
              value={
                item.status === 'confirmado'
                  ? exportTargets(data, item).join(' · ') || undefined
                  : 'Nada mientras esté propuesto'
              }
            />
          </section></Card>
          {item.fields ? <Card asChild className="min-w-0 p-4"><section><FieldTable item={item} /></section></Card> : null}
          <Card asChild className={`min-w-0 scroll-mt-20 p-4 ${editing ? 'border-gray-900' : ''}`}><section ref={fileRef} id="archivo">
            {editing ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-100 px-3 py-2 text-sm">
                <span>
                  Edita <code className="font-mono text-[13px]">{itemPath(item.id)}</code> en tu editor. Premisa lo vuelve a leer al volver a esta pestaña.
                </span>
                <Button variant="outline" size="touch" onClick={onEdited}>
                  Listo
                </Button>
              </div>
            ) : null}
            <header className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Archivo {item.id}.md</h2>
              <Button
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(item.document ?? '').then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1500)
                  })
                }}
              >
                <Copy size={14} />
                {copied ? 'Copiado' : 'Copiar'}
              </Button>
            </header>
            <pre className="max-w-full min-w-0 overflow-x-auto rounded-lg bg-gray-100 px-4 py-3 text-xs leading-5 text-gray-900">{item.document}</pre>
          </section></Card>
        </div>
        <Card asChild className="min-w-0 p-4"><aside>
          <h2 className="mb-2 text-sm font-semibold">Relacionados</h2>
          <ul className="space-y-2 text-sm">
            {(item.related ?? []).map((related) => (
              <li key={related} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1"><IdPill id={related} /> <span className="min-w-0 break-words">{titleOf(data, related)}</span></li>
            ))}
            {(item.relations ?? []).map((relation) => (
              <li key={relation.target} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1"><IdPill id={relation.target} /> <span className="min-w-0 break-words">{titleOf(data, relation.target)}</span></li>
            ))}
            {(item.related ?? []).length === 0 && (item.relations ?? []).length === 0 ? <li className="text-gray-400">Sin relacionados.</li> : null}
          </ul>
        </aside></Card>
      </div>
      </div>
    </div>
  )
}

export { GenerateScreen } from '@/components/generate-screen'

export { SettingsScreen } from '@/components/settings-screen'

function FieldTable({ item }: { item: BoardItem }) {
  const cell = 'px-0 pr-4 last:pr-0 py-1.5 align-top break-words whitespace-normal'
  return (
    <div className="mt-4 min-w-0">
      <h3 className="mb-2 text-sm font-semibold">Campos</h3>
      <Table className="w-full text-left text-sm">
        <TableHeader className="text-xs text-gray-400">
          <TableRow className="border-gray-100 hover:bg-transparent">
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>Nombre</TableHead>
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>Tipo</TableHead>
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>Regla</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(item.fields ?? []).map((field) => (
            <TableRow key={field.name} className="border-gray-100 hover:bg-transparent">
              <TableCell className={`${cell} font-mono text-xs`}>{field.name}</TableCell>
              <TableCell className={cell}>{field.type}</TableCell>
              <TableCell className={`${cell} text-gray-500`}>{field.rule ?? '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function SourceBlock({ item }: { item: BoardItem }) {
  const preview = item.sourcePreview
  if (!preview) return null
  // Gutter as wide as the longest line number, so 2- and 3-digit files keep the same left edge.
  const gutter = `${String(Math.max(...preview.lines.map((line) => line.number), 0)).length}ch`
  return (
    <div className="mt-5 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-semibold text-gray-900">Fuente</span>
          <span className="min-w-0 break-all text-gray-500">{PROJECT_DIR}/{preview.file}:{preview.focus}</span>
        </p>
        <Button asChild variant="link" size="auto" className="gap-1 text-gray-900">
          <a href={`#origen-${item.id}`}>
            <ExternalLink size={14} />
            <span className="underline underline-offset-2">Abrir origen</span>
          </a>
        </Button>
      </div>
      <pre id={`origen-${item.id}`} className="mt-3 max-w-full min-w-0 overflow-x-auto rounded-lg bg-gray-100 py-2 font-mono text-[13px] leading-6 text-gray-900">
        {preview.lines.map((line) => (
          <div key={line.number} className={`border-l-2 px-4 ${line.number === preview.focus ? 'border-source-focus-border bg-source-focus' : 'border-transparent'}`}>
            <span className="mr-4 inline-block text-right text-gray-400 tabular-nums" style={{ width: gutter }}>{line.number}</span>
            {line.text}
          </div>
        ))}
      </pre>
    </div>
  )
}

/** Usar / Evitar of a pattern, in the confirmed and error colours of the palette. */
function StanceTag({ stance }: { stance: 'usar' | 'evitar' }) {
  return stance === 'evitar' ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-error-soft px-1.5 py-0.5 text-xs font-medium text-status-error-text">
      <X size={12} strokeWidth={2.5} aria-hidden="true" /> Evitar
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-confirmed-soft px-1.5 py-0.5 text-xs font-medium text-status-confirmed-text">
      <Check size={12} strokeWidth={2.5} aria-hidden="true" /> Usar
    </span>
  )
}

const detailRowClass =
  'grid grid-cols-1 gap-x-4 gap-y-1 border-t border-gray-100 py-2 first:border-t-0 @sm:grid-cols-[minmax(7.5rem,max-content)_minmax(0,1fr)]'

function SeverityDetail({ item }: { item: BoardItem }) {
  return (
    <div className={detailRowClass}>
      <span className="text-gray-400">Severidad</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <SeverityTag severity={item.severity} />
        {item.severityMissing ? <span className="text-xs break-words text-gray-500">Sin indicar en el archivo</span> : null}
      </span>
    </div>
  )
}

function Detail({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <div className={detailRowClass}>
      <span className="text-gray-400">{label}</span>
      <span className="min-w-0 break-words">{value}</span>
    </div>
  )
}



function ItemStatus({ item }: { item: BoardItem }) {
  if (item.status === 'propuesto') return <StatusTag tone="propuesto" />
  return <StatusTag tone="confirmado" />
}

function EmptyPanel({ children }: { children: string }) {
  return (
    <Card asChild className="px-4 py-6"><section>
      <EmptyNotice>{children}</EmptyNotice>
    </section></Card>
  )
}

function typeIntro(type: ItemType, total: number, confirmed: number, proposed: number, errors: number): string {
  if (type === 'BR') return `${total} reglas · ${confirmed} confirmadas · ${proposed} propuesta. La tabla funciona siempre; el diagrama aparece cuando las reglas tienen flow y order.`
  if (type === 'AR') {
    return proposed === 0
      ? `${total} reglas, todas confirmadas. Las capas y su orden se declaran en ${configPath()}.`
      : `${total} reglas · ${confirmed} confirmadas · ${proposed} propuestas. Las capas y su orden se declaran en ${configPath()}.`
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

/** «← Volver» link at the top of a detail page. */
function BackButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="link" size="auto" className="group gap-1.5 font-normal text-gray-500 hover:text-gray-900 hover:no-underline" onClick={onClick}>
      <ArrowLeft size={14} className="transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
      {children}
    </Button>
  )
}

function HeaderCheckbox({ selection, ids, label }: { selection: RowSelection; ids: string[]; label: string }) {
  const all = ids.length > 0 && ids.every((id) => selection.has(id))
  const some = ids.some((id) => selection.has(id))
  return (
    <Label className="h-11 min-w-11 cursor-pointer gap-0 font-normal">
      <span className="flex size-11 shrink-0 items-center justify-center">
        <Checkbox
          aria-label={label}
          checked={all ? true : some ? 'indeterminate' : false}
          disabled={ids.length === 0}
          onCheckedChange={() => (all ? selection.clear() : selection.set(ids))}
        />
      </span>
      {/* Only visible when the table is shown as cards and this checkbox stands alone. */}
      <span className="stack-only text-sm font-normal text-gray-900" aria-hidden="true">
        {all ? 'Quitar selección' : 'Seleccionar todas'}
      </span>
    </Label>
  )
}

function RowCheckbox({ selection, id }: { selection: RowSelection; id: string }) {
  return (
    <Label className="size-11 cursor-pointer justify-center" onClick={(event) => event.stopPropagation()}>
      <Checkbox aria-label={`Seleccionar ${id}`} checked={selection.has(id)} onCheckedChange={() => selection.toggle(id)} />
    </Label>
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
            <Button variant="outline" size="touch" onClick={selection.clear}>
              Quitar selección
            </Button>
            <Button
              variant="outline" size="touch"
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
            </Button>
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

/** Current value of a status colour token, so exported SVGs match the palette on screen. */
