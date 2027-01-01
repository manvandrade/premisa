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
import { IdPill, SeverityTag, StatusTag, SupersededBadge } from '@/components/item-badges'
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
import { FolioSpeech, findingKey } from '@/components/folio-speech'
import type { FolioActionId, FolioFinding } from '@/lib/types'
import { nextPendingId, reviewKeyAction } from '@/lib/review-keys'
import { AmberNotice, Segmented, SelectionStrip } from '@/components/controls'
import { RowMenu } from '@/components/row-menu'
import { apiFetch } from '@/lib/api'
import { cardinalityLabel, missingContext } from '@/lib/format'
import { presentItemDocument } from '@/lib/present-document'
import { useFolio } from '@/lib/folio-provider'
import { joinList, typeTitle } from '@/i18n'
import { useUi } from '@/lib/language'
import type { BoardData, BoardItem, ItemType, RejectedItem } from '@/lib/types'
import { diagramPalette } from '@/lib/theme'
import { defaultRegistry } from '../../core/adapters'
import { adaptersForItem, configuredDestinations } from '../../core/export-registry'
import { resolveExportAdapters } from '../../core/resolve-adapters'
import { itemSeverity } from '../../core/severity'
import type { ExportItem } from '../../core/render-export'
import { configPath, itemPath, PROJECT_DIR } from '../../core/paths'

function momentTitle(moment: string, t: ReturnType<typeof useUi>['t']): string {
  if (moment === 'commit') return t('moment.commit')
  if (moment === 'tarea') return t('moment.tarea')
  if (moment === 'merge') return t('moment.merge')
  return moment
}

function momentHint(moment: string, t: ReturnType<typeof useUi>['t']): string | undefined {
  if (moment === 'commit') return t('moment.commitHint')
  if (moment === 'tarea') return t('moment.tareaHint')
  if (moment === 'merge') return t('moment.mergeHint')
  return undefined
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
  onConfirm: (ids: string[], supersedes?: string[]) => Promise<boolean>
  onDiscard: (ids: string[]) => Promise<boolean>
  onEdit: (id: string) => void
}) {
  const { t, lang } = useUi()
  const folio = useFolio()
  const rows = attention(data, lang)
  const [stampHold, setStampHold] = useState<AttentionRow | null>(null)
  const [tab, setTab] = useState<ItemType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [kept, setKept] = useState<Set<string>>(() => new Set())
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set())
  const visible = rows.filter((row) => (tab === 'all' || rowType(row) === tab) && matchesQuery(row, query))
  const groups = groupRows(visible)
  const ordered = groups.flatMap((group) => group.rows)
  const orderedIds = ordered.map((row) => row.id)
  const selected = stampHold ?? ordered.find((row) => row.id === selectedId) ?? ordered[0] ?? null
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

  async function act(row: AttentionRow, action: 'confirm' | 'discard', supersedes?: string[]) {
    if (!row.item || busy) return
    if (action === 'confirm' && row.tone !== 'propuesto') return
    const next = afterAct(row, action === 'confirm')
    const ok =
      action === 'confirm'
        ? supersedes && supersedes.length > 0
          ? await onConfirm([row.id], supersedes)
          : await onConfirm([row.id])
        : await onDiscard([row.id])
    if (ok && action === 'confirm' && folio.mounted) {
      setStampHold({
        ...row,
        item: row.item ? { ...row.item, status: 'confirmado' } : row.item,
      })
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)))
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const mode = folio.getState().mode
        if (mode === 'speaking' || mode === 'watching' || mode === 'reading') break
        await new Promise((resolve) => window.setTimeout(resolve, 50))
      }
      const stamped = folio.waitForStamp()
      folio.dispatch({ type: 'confirm' })
      await stamped
      setStampHold(null)
    }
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

  useEffect(() => {
    if (!folio.mounted) return
    if (!selected || stampHold) return
    const findings = itemFindings(data, selected.id, dismissed)
    if (findings.length === 0) {
      folio.dispatch({ type: 'findingHidden' })
      return
    }
    folio.dispatch({ type: 'findingShown', source: findings[0]?.anchor === 'source-line' })
  }, [data, dismissed, folio.dispatch, folio.mounted, selected?.id, stampHold])

  useEffect(() => {
    if (!folio.mounted) return
    return () => folio.dispatch({ type: 'findingHidden' })
  }, [folio.dispatch, folio.mounted])

  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-xl font-bold tracking-[-0.02em]">{t('review.title')}</h1>
        <div className="mt-4">
          <MissingContextNotice />
        </div>
      </div>
    )
  }

  const tabs = [
    { value: 'all' as const, label: t('review.all'), count: rows.length },
    ...reviewTypeOrder.map((type) => ({ value: type, label: reviewTypeLabel(type, lang), count: rows.filter((row) => rowType(row) === type).length })),
  ]

  return (
    <div className="@container">
      <div className="flex flex-col @4xl:h-[calc(100dvh-6.375rem)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-[-0.02em]">{t('review.title')}</h1>
          <p className="mt-1 text-base text-muted-foreground">
            {t(proposedRows.length === 1 ? 'review.proposed.one' : 'review.proposed.many', { count: proposedRows.length })}
            {sources.length === 1 ? (
              <>
                {t('review.fromOne')}
                <code className="font-mono text-[13px] text-gray-700">{sources[0]}</code>
              </>
            ) : sources.length > 1 ? (
              t('review.fromMany', { count: sources.length })
            ) : null}
            {` · ${t(reviewed === 1 ? 'review.reviewed.one' : 'review.reviewed.many', { count: reviewed })}`}
            {errors > 0 ? ` · ${t('review.errors', { count: errors })}` : ''}
            {t('review.exportHint')}
          </p>
        </div>
        {proposedRows.length > 0 ? (
          <div className="flex gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="danger" disabled={busy}>
                  {t('review.discardAll')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('review.discardAsk', { count: proposedRows.length })}</AlertDialogTitle>
                  <AlertDialogDescription>{t('review.discardUndo')}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('review.cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void bulk(proposedRows.map((row) => row.id), 'discard')}>{t('review.discardAll')}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button disabled={busy} onClick={() => void bulk(proposedRows.map((row) => row.id), 'confirm')}>
              <Check size={16} />
              {pendingId === '*' ? t('review.saving') : t('review.confirmCount', { count: proposedRows.length })}
            </Button>
          </div>
        ) : null}
      </div>
      {confirmError ? (
        <p role="alert" className="mt-3 text-sm text-alert-error-text">
          {confirmError}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented label={t('review.filterType')} value={tab} options={tabs} onChange={setTab} />
        <div className="relative w-full sm:w-60">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted" aria-hidden />
          <Input
            type="search"
            aria-label={t('review.filterText')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('review.filterText')}
            className="h-9 bg-surface-subtle pl-9"
          />
        </div>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 gap-5 @4xl:grid-cols-[360px_minmax(0,1fr)] @4xl:grid-rows-[minmax(0,1fr)]">
        <Card asChild className="order-2 flex min-h-0 min-w-0 flex-col overflow-hidden max-h-[70vh] @4xl:order-1 @4xl:max-h-none"><section aria-label={t('review.list')}>
          <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2">
            <Label className="flex-1 cursor-pointer gap-3">
              <Checkbox
                checked={allChecked ? true : checkedRows.length > 0 ? 'indeterminate' : false}
                disabled={visibleSelectable.length === 0}
                onCheckedChange={() => setChecked(allChecked ? new Set() : new Set(visibleSelectable.map((row) => row.id)))}
              />
              <span aria-live="polite">
                {checkedRows.length > 0 ? t(checkedRows.length === 1 ? 'review.selected.one' : 'review.selected.many', { count: checkedRows.length }) : t('review.selectAll')}
              </span>
            </Label>
            {checkedRows.length > 0 ? (
              <div className="flex gap-2">
                <Button variant="danger" disabled={busy} onClick={() => void bulk(checkedRows.map((row) => row.id), 'discard')}>
                  {t('review.discard')}
                </Button>
                {checkedProposed.length > 0 ? (
                  <Button disabled={busy} onClick={() => void bulk(checkedProposed, 'confirm')}>
                    {t('review.confirmCount', { count: checkedProposed.length })}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-3">
            {ordered.length === 0 ? (
              <div className="p-4">
                <EmptyNotice>{rows.length === 0 ? t('review.empty') : t('review.noFilter')}</EmptyNotice>
              </div>
            ) : null}
            {groups.map((group) => {
              const key = group.type ?? 'otros'
              const isCollapsed = collapsed.has(key)
              const groupProposed = group.rows.filter((row) => row.tone === 'propuesto').map((row) => row.id)
              const groupLabel = group.type ? reviewTypeLabel(group.type, lang) : t('review.other')
              return (
                <div key={key} role="group" aria-label={groupLabel}>
                  <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-card px-2 py-1 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">
                    <Button variant="ghost" className="-ml-2 h-8 px-2 hover:bg-transparent" onClick={() => toggleGroup(key)} aria-expanded={!isCollapsed}>
                      <ChevronDown size={16} className={`text-muted-foreground ${isCollapsed ? '-rotate-90' : ''}`} aria-hidden />
                      {groupLabel}
                      <span className="font-normal text-text-muted">{group.rows.length}</span>
                    </Button>
                    {groupProposed.length > 0 ? (
                      <Button variant="link" className="h-11 px-1 text-gray-900 underline" disabled={busy} onClick={() => void bulk(groupProposed, 'confirm')}>
                        {t('review.confirmCount', { count: groupProposed.length })}
                      </Button>
                    ) : null}
                  </div>
                  {isCollapsed ? null : (
                    <ul>
                      {group.rows.map((row) => (
                        <li
                          key={row.id}
                          data-row={row.id}
                          className={`my-1 flex items-center gap-2 rounded-md border px-3 py-3 text-sm ${
                            selected?.id === row.id ? 'border-border bg-muted' : 'border-transparent hover:bg-surface-subtle'
                          }`}
                        >
                          <Checkbox
                            aria-label={t('review.selectId', { id: row.id })}
                            checked={checked.has(row.id)}
                            disabled={!row.item}
                            onCheckedChange={() => toggle(row.id)}
                          />
                          <Button
                            variant="surface"
                            size="auto"
                            aria-current={selected?.id === row.id ? 'true' : undefined}
                            className="min-w-0 flex-1 shrink gap-2 rounded-none"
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
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{row.title}</span>
                            {itemFindings(data, row.id, dismissed).length > 0 ? (
                              <span className="finding-dot" title={t('folio.findingDot')} aria-label={t('folio.findingDot')} />
                            ) : null}
                            {row.tone === 'error' ? (
                              <span className="shrink-0 text-xs font-medium text-status-error-text">{t('review.errorLine', { line: row.line })}</span>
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
          <p className="border-t border-border bg-surface-subtle px-4 py-3 text-xs text-muted-foreground pointer-coarse:hidden">
            {t('review.shortcuts')}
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
            onConfirm={(supersedes) => void act(selected, 'confirm', supersedes)}
            onDiscard={() => void act(selected, 'discard')}
            onKeepApart={(ids) => setKept((current) => new Set([...current, ...ids.map((id) => pairKey(selected.id, id))]))}
            onMerge={(ids) => void bulk(ids, 'discard')}
            dismissed={dismissed}
            onDismiss={(finding) => setDismissed((current) => new Set([...current, findingKey(finding)]))}
            stamping={Boolean(stampHold)}
          />
        ) : (
          <Card asChild className="order-1 p-6 text-sm text-gray-500 @4xl:order-2"><p>
            {rows.length === 0 ? t('review.emptyDetail') : t('review.noFilter')}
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
  dismissed,
  onDismiss,
  stamping,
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
  onConfirm: (supersedes?: string[]) => void
  onDiscard: () => void
  onKeepApart: (ids: string[]) => void
  onMerge: (ids: string[]) => void
  dismissed: Set<string>
  onDismiss: (finding: FolioFinding) => void
  stamping: boolean
}) {
  const { t, lang } = useUi()
  const item = row.item
  const actions = reviewRowActions(row)
  const busy = pendingId !== null || stamping
  const confirming = pendingId === row.id
  const stamped = stamping || item?.status === 'confirmado'
  const detailRef = useCrossfade<HTMLElement>(row.id)
  const findings = itemFindings(data, row.id, dismissed)
  const [supersedeIds, setSupersedeIds] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    setSupersedeIds(new Set())
  }, [row.id])
  const marked = overlaps.filter((id) => supersedeIds.has(id))
  const folioRow =
    findings.length > 0 ? (
      <FolioSpeech
        key={row.id}
        findings={findings}
        itemId={row.id}
        onAction={(action, finding) => handleFolioAction(action, finding, { onOpenItem, onDismiss, rowId: row.id })}
      />
    ) : null
  return (
    <Card asChild className="@container order-1 min-h-0 min-w-0 scroll-mt-32 overflow-y-auto p-4 sm:p-5 @4xl:order-2"><article ref={detailRef} id="review-detail" aria-label={t('review.detail', { id: row.id })}>
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <IdPill id={row.id} />
            <span className="min-w-0 break-words">{row.kind}</span>
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="mr-1 font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums" aria-live="polite">
              {t('review.position', { position: Math.max(position, 1), total: Math.max(total, 1) })}
            </span>
            <Button variant="outline" size="icon" aria-label={t('review.prev')} disabled={!onPrevious || stamping} onClick={onPrevious}>
              <ArrowUp size={16} />
            </Button>
            <Button variant="outline" size="icon" aria-label={t('review.next')} disabled={!onNext || stamping} onClick={onNext}>
              <ArrowDown size={16} />
            </Button>
          </div>
        </div>
        <div className="mt-3 flex items-start justify-between gap-4">
          <h2 className="min-w-0 flex-1 text-lg leading-[1.3] font-bold tracking-[-0.02em] break-words text-foreground">{row.title}</h2>
          <div className="stamp-slot" data-folio-stamp-slot="">
            <div className="stamp-anchor" data-folio-stamp-anchor="" aria-hidden="true" />
            {stamped ? (
              <span className="folio-stamp-target" data-folio-stamp-tag="">
                <StatusTag tone="confirmado" />
              </span>
            ) : (
              <StatusTag tone={row.tone} />
            )}
          </div>
        </div>
        {item ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {actions.confirm ? (
              <Button disabled={busy} onClick={() => onConfirm(marked.length > 0 ? marked : undefined)}>
                <Check size={16} />
                {confirming ? t('review.confirming') : marked.length > 0 ? t('review.confirmSupersede') : t('review.confirmContinue')}
              </Button>
            ) : null}
            {actions.edit ? (
              <Button variant="outline" disabled={stamping} onClick={onEdit}>
                {t('review.edit')}
              </Button>
            ) : null}
            {actions.discard ? (
              <Button variant="danger" disabled={busy} onClick={onDiscard}>
                {t('review.discard')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>

      {folioRow}

      {row.tone === 'error' ? (
        <Alert variant="error" className="mt-4 px-3 py-2">
          <AlertDescription>
            {t('attention.line', { message: row.message, line: row.line })}
          </AlertDescription>
        </Alert>
      ) : item ? (
        <>
          {item.status === 'propuesto' && overlaps.length > 0 ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>
                <p className="font-semibold">
                  {item.type === 'BR' ? t('review.overlapBR') : t('review.overlapOther')}
                </p>
                <ul className="mt-3 space-y-3">
                  {overlaps.map((id) => {
                    const confirmed = data.items.find((entry) => entry.id === id)
                    if (!confirmed) return null
                    return (
                      <li key={id} className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <Checkbox
                            id={`supersede-${row.id}-${id}`}
                            checked={supersedeIds.has(id)}
                            disabled={busy}
                            aria-label={t('review.supersedeId', { id })}
                            onCheckedChange={(value) => {
                              setSupersedeIds((current) => {
                                const next = new Set(current)
                                if (value === true) next.add(id)
                                else next.delete(id)
                                return next
                              })
                            }}
                          />
                          <Button
                            variant="link"
                            size="auto"
                            className="h-auto min-w-0 justify-start px-0 font-mono text-[13px] font-medium text-gray-900"
                            onClick={() => onOpenItem(id)}
                          >
                            {id}
                          </Button>
                        </div>
                        {item.type === 'BR' && confirmed.when && confirmed.then ? (
                          <div className="mt-1.5 grid min-w-0 gap-2 @md:grid-cols-2">
                            <p className="min-w-0 break-words">
                              <span className="text-gray-500">{t('if')} </span>
                              {confirmed.when}
                            </p>
                            <p className="min-w-0 break-words">
                              <span className="text-gray-500">{t('then')} </span>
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
              <p className="font-medium text-gray-900">{t('review.sentBack')}</p>
              <p className="mt-0.5 whitespace-pre-line text-gray-600">{item.reviewNote}</p>
            </div>
          ) : null}

          {severityNotice(item, lang) ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>{severityNotice(item, lang)}</AmberNotice>
            </div>
          ) : null}

          {siblings.length > 0 ? (
            <div className="mt-4">
              <AmberNotice
                icon={<CircleAlert size={18} />}
                actions={
                  <>
                    <Button variant="outline" onClick={() => onKeepApart(siblings)}>
                      {t('review.keepApart')}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      title={t('review.mergeTitle', { id: row.id, ids: joinList(lang, siblings) })}
                      onClick={() => onMerge(siblings)}
                    >
                      {t('review.merge')}
                    </Button>
                  </>
                }
              >
                <span className="font-semibold">{t('review.sameLine', { ids: joinList(lang, [row.id, ...siblings]) })}</span>{t('review.sameRule')}
              </AmberNotice>
            </div>
          ) : null}

          <dl className="review-meta-grid mt-4">
            <ReviewMetaSeverity item={item} />
            <ReviewMeta label={t('field.scope')} value={scopeText(item.scope, lang)} />
            <ReviewMeta label={t('field.origin')} value={item.origin} />
            <ReviewMeta label={t('field.definition')} value={item.definition} />
            <ReviewMeta label={t('field.decision')} value={item.decision} />
            <ReviewMeta label={t('field.reason')} value={item.reason} />
            <ReviewMeta label={t('field.rejected')} value={item.rejectedAlternative} />
            <ReviewMeta label={t('field.layer')} value={item.layer} />
            <ReviewMeta label={t('field.kind')} value={item.kind ? t(item.kind === 'patron' ? 'kind.patronTitle' : 'kind.capaTitle') : undefined} />
            {item.stance ? (
              <>
                <dt className="font-medium text-muted-foreground">{t('field.stance')}</dt>
                <dd className="min-w-0">
                  <StanceTag stance={item.stance} />
                </dd>
              </>
            ) : null}
            <ReviewMeta label={t('field.flow')} value={item.flow ? `${item.flow}${item.order !== undefined ? ` · ${item.order}` : ''}` : undefined} />
            <ReviewMeta label={t('field.command')} value={item.command} />
            <dt className="font-medium text-muted-foreground">{t('field.file')}</dt>
            <dd className="min-w-0">
              <Button variant="link" size="auto" className="min-w-0 justify-start font-mono text-xs font-normal break-all text-foreground" onClick={() => onOpenItem(item.id)}>
                {itemPath(item.id)}
              </Button>
            </dd>
          </dl>

          {item.fields ? <FieldTable item={item} /> : null}
          {item.when && item.then ? (
            <div className="mt-4 grid min-w-0 gap-3 @md:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">{t('if')}</p>
                <p className="mt-1 font-medium break-words">{item.when}</p>
              </div>
              <div className="min-w-0 rounded-lg border border-gray-200 p-3">
                <p className="text-xs text-gray-400">{t('then')}</p>
                <p className="mt-1 font-medium break-words">{item.then}</p>
              </div>
            </div>
          ) : null}
          {item.relations && item.relations.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-400">{t('review.relations')}</span>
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
  const { t, lang } = useUi()
  const actions: RowActions = { busy: pendingId !== null, onOpenItem, onEdit, onReview, onSendBack }
  const items = data.items.filter((item) => item.type === type)
  const rejected = (data.rejected ?? []).filter((item) => item.type === type)
  const confirmed = items.filter((item) => item.status === 'confirmado').length
  const proposed = items.filter((item) => item.status === 'propuesto').length
  const total = items.length + rejected.length
  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{typeTitle(lang, type)}</h1>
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
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{typeTitle(lang, type)}</h1>
          {total > 0 ? <p className="mt-1 text-sm text-gray-500">{typeIntro(type, total, confirmed, proposed, rejected.length, t)}</p> : null}
        </div>
      </div>
      <div className="mt-5 space-y-4">
        {type === 'BR' && items.length === 0 ? <EmptyPanel>{t('type.empty.BR')}</EmptyPanel> : null}
        {type === 'BR' && items.length > 0 ? <BusinessView items={items} actions={actions} /> : null}
        {type === 'AR' ? <ArchitectureView data={data} items={items} actions={actions} /> : null}
        {type === 'DT' && items.length === 0 ? <EmptyPanel>{t('type.empty.DT')}</EmptyPanel> : null}
        {type === 'DT' && items.length > 0 ? <EntityView items={items} actions={actions} /> : null}
        {type === 'HR' && total === 0 ? <EmptyPanel>{t('type.empty.HR')}</EmptyPanel> : null}
        {type === 'HR' && total > 0 ? <QualityView items={items} rejected={rejected} actions={actions} /> : null}
      </div>
    </div>
  )
}

function BusinessView({ items, actions }: { items: BoardItem[]; actions: RowActions }) {
  const { t } = useUi()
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
          <h2 className="font-semibold">{t('br.table')}</h2>
          <Segmented
            label={t('br.filter')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('br.all'), count: items.length },
              { value: 'confirmado', label: t('br.confirmed'), count: items.filter((item) => item.status === 'confirmado').length },
              { value: 'propuesto', label: t('br.proposed'), count: items.filter((item) => item.status === 'propuesto').length },
            ]}
          />
        </header>
        <SendBackStrip selection={selection} items={items} noun={['br.selected.one', 'br.selected.many']} actions={actions} />
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={rows.map((item) => item.id)} label={t('br.selectAll')} /></TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('br.id')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('if')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('then')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('field.flow')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('br.status')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">{t('br.actions')}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="p-0 whitespace-normal py-3 text-gray-500">
                  {t('br.noFilter')}
                </TableCell>
              </TableRow>
            ) : null}
            {rows.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3 pr-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label={t('if')} className="p-0 whitespace-normal py-3 pr-3">{item.when}</TableCell>
                <TableCell data-label={t('then')} className="p-0 whitespace-normal py-3 pr-3">{item.then}</TableCell>
                <TableCell data-label={t('field.flow')} className="p-0 whitespace-normal py-3 pr-3 text-xs whitespace-nowrap text-gray-500">{item.flow ? t('br.step', { flow: item.flow, order: item.order ?? '?' }) : t('br.noFlow')}</TableCell>
                <TableCell data-label={t('br.status')} className="p-0 whitespace-normal py-3"><ItemStatus item={item} onOpenItem={onOpenItem} /></TableCell>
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
  const { t } = useUi()
  const { onOpenItem } = actions
  const patterns = items.filter((item) => item.kind === 'patron' || item.stance)
  const selection = useRowSelection(patterns)
  return (
    <>
      <Card asChild className="p-4"><section>
        <h2 className="font-semibold break-words">
          {t('ar.layers')}{' '}
          <span className="font-normal text-gray-400">
            {data.layers.length === 0 ? t('ar.noLayersConfig') : t('ar.layersList', { layers: data.layers.join(', ') })}
          </span>
        </h2>
        {data.layers.length === 0 ? <p className="mt-4 text-sm text-gray-500">{t('ar.noLayersYet')}</p> : null}
        {data.layers.length > 0 ? (
          <div className="mt-4">
            <LayerStack layers={data.layers} items={items} showUnlayered={false} onOpenItem={onOpenItem} />
          </div>
        ) : null}
      </section></Card>
      <Card asChild className="p-4"><section>
        <h2 className="mb-3 font-semibold">{t('ar.patterns')}</h2>
        {patterns.length === 0 ? <p className="text-sm text-gray-500">{t('ar.noPatterns')}</p> : null}
        {patterns.length > 0 ? (
        <>
        <SendBackStrip selection={selection} items={patterns} noun={['ar.selected.one', 'ar.selected.many']} actions={actions} />
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={patterns.map((item) => item.id)} label={t('ar.selectAll')} /></TableHead>
              <TableHead className="h-auto px-0 text-inherit w-24 pr-4 pb-2 font-medium">{t('br.id')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-28 pr-4 pb-2 font-medium">{t('field.stance')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-[34%] pr-6 pb-2 font-medium">{t('ar.pattern')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pr-6 pb-2 font-medium">{t('field.reason')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-28 pr-2 pb-2 font-medium">{t('br.status')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">{t('br.actions')}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patterns.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1 align-middle"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3.5 pr-4 align-middle whitespace-nowrap"><IdPill id={item.id} /></TableCell>
                <TableCell data-label={t('field.stance')} className="p-0 whitespace-normal py-3.5 pr-4 align-middle whitespace-nowrap">
                  <StanceTag stance={item.stance === 'evitar' ? 'evitar' : 'usar'} />
                </TableCell>
                <TableCell data-label={t('ar.pattern')} className="p-0 whitespace-normal py-3.5 pr-6 align-middle leading-5 font-medium text-gray-900">{item.title}</TableCell>
                <TableCell data-label={t('field.reason')} className="p-0 whitespace-normal py-3.5 pr-6 align-middle leading-5 text-gray-500">
                  {item.body ? <span className="line-clamp-2" title={plainBody(item.body)}><InlineMarkdown text={item.body} /></span> : '—'}
                </TableCell>
                <TableCell data-label={t('br.status')} className="p-0 whitespace-normal py-3.5 pr-2 align-middle whitespace-nowrap"><ItemStatus item={item} onOpenItem={onOpenItem} /></TableCell>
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
  const { t } = useUi()
  const { onOpenItem } = actions
  const [selectedId, setSelectedId] = useState(
    items.find((item) => item.status === 'confirmado' && item.fields?.some((field) => field.rule))?.id ?? items[0]?.id ?? '',
  )
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  return (
    <>
      <Card asChild className="p-4"><section>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">{t('dt.entities')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">{t('dt.export')}</span>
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
              <ItemStatus item={selected} onOpenItem={onOpenItem} />
            </p>
            <span className="flex flex-wrap items-center gap-3">
              <Button variant="link" className="h-11 px-1 text-gray-900 underline" onClick={() => onOpenItem(selected.id)}>
                {t('dt.open')}
              </Button>
              {selected.status === 'confirmado' ? (
                <Button variant="outline" size="touch" disabled={actions.busy} onClick={() => void actions.onSendBack([selected.id])}>
                  <SquareCheck size={16} />
                  {t('dt.sendBack')}
                </Button>
              ) : (
                <Button variant="outline" size="touch" onClick={() => actions.onReview(selected.id)}>
                  {t('dt.review')}
                </Button>
              )}
            </span>
          </header>
          <FieldTable item={selected} />
          <p className="mt-3 text-xs text-gray-400">{t('dt.source', { path: `${PROJECT_DIR}/${selected.source.replace('#L', ':')}` })}</p>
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
  const { t } = useUi()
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
      label={momentTitle(moment, t)}
      hint={momentHint(moment, t)}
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
              {expanded ? t('hr.showLess') : hidden === 1 ? t('hr.showOne') : t('hr.showAll', { count: items.length })}
              <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} aria-hidden="true" />
            </Button>
          ) : null}
        </>
      }
    >
      {items.length === 0 ? <li className="px-3 py-2.5 text-[13px] text-gray-400">{t('hr.noRules')}</li> : null}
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
  const { t } = useUi()
  const { onOpenItem } = actions
  const selection = useRowSelection(items)
  const moments = ['commit', 'tarea', 'merge']
  return (
    <>
      {rejected.map((item) => (
        <Alert key={item.id} variant="error" className="flex flex-wrap items-center justify-between gap-3 rounded-xl">
          <span>{t('hr.unreadable', { id: item.id, title: item.title, line: item.line, message: item.message })}</span>
          <Button variant="outline" onClick={() => onOpenItem(item.id)}>{t('board.openFile')}</Button>
        </Alert>
      ))}
      <Card asChild className="p-4"><section>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">{t('hr.pipeline')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-400">{t('dt.export')}</span>
            <Button variant="outline" size="xs" onClick={() => downloadText('pipeline.svg', pipelineSvg(items, t), 'image/svg+xml')}>
              SVG
            </Button>
            <Button variant="outline" size="xs" onClick={() => void downloadPipelinePng(items, t)}>
              PNG
            </Button>
            <Button variant="outline" size="xs" onClick={() => downloadText('pipeline.mmd', pipelineMermaid(items, t), 'text/plain')}>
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
        <h2 className="mb-3 font-semibold">{t('hr.commands')}</h2>
        <SendBackStrip selection={selection} items={items} noun={['br.selected.one', 'br.selected.many']} actions={actions} />
        <Table className="stack-table w-full text-left text-sm">
          <TableHeader className="text-xs text-gray-400">
            <TableRow className="border-gray-100 hover:bg-transparent">
              <TableHead className="h-auto px-0 text-inherit w-10 pb-2 font-medium"><HeaderCheckbox selection={selection} ids={items.map((item) => item.id)} label={t('hr.selectAll')} /></TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('br.id')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('hr.rule')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('field.command')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('hr.moment')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('br.status')}</TableHead>
              <TableHead className="h-auto px-0 text-inherit w-12 pb-2"><span className="sr-only">{t('br.actions')}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && rejected.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="p-0 whitespace-normal py-3 text-gray-500">
                  {t('type.empty.HR')}
                </TableCell>
              </TableRow>
            ) : null}
            {items.map((item) => (
              <TableRow key={item.id} className="cursor-pointer border-gray-100" data-state={selection.has(item.id) ? 'selected' : undefined} onClick={() => onOpenItem(item.id)}>
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1"><RowCheckbox selection={selection} id={item.id} /></TableCell>
                <TableCell className="p-0 whitespace-normal py-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label={t('hr.rule')} className="p-0 whitespace-normal py-3">{item.title}</TableCell>
                <TableCell data-label={t('field.command')} className="p-0 whitespace-normal py-3 font-mono text-xs">{item.command}</TableCell>
                <TableCell data-label={t('hr.moment')} className="p-0 whitespace-normal py-3">{item.when ? momentTitle(item.when, t) : '—'}</TableCell>
                <TableCell data-label={t('br.status')} className="p-0 whitespace-normal py-3"><ItemStatus item={item} onOpenItem={onOpenItem} /></TableCell>
                <TableCell data-cell="menu" className="p-0 whitespace-normal py-1 text-right"><ItemRowMenu item={item} actions={actions} /></TableCell>
              </TableRow>
            ))}
            {rejected.map((item) => (
              <TableRow key={item.id} className="border-gray-100 hover:bg-transparent">
                <TableCell data-cell="select" className="p-0 whitespace-normal py-1" />
                <TableCell className="p-0 whitespace-normal py-3"><IdPill id={item.id} /></TableCell>
                <TableCell data-label={t('hr.rule')} className="p-0 whitespace-normal py-3">{item.title}</TableCell>
                <TableCell data-label={t('field.command')} className="p-0 whitespace-normal py-3 font-mono text-xs">{item.command ?? '—'}</TableCell>
                <TableCell data-label={t('hr.moment')} className="p-0 whitespace-normal py-3">—</TableCell>
                <TableCell data-label={t('br.status')} className="p-0 whitespace-normal py-3"><StatusTag tone="error" /></TableCell>
                <TableCell className="p-0 whitespace-normal py-1" />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section></Card>
    </>
  )
}

function pipelineRows(items: BoardItem[], t: ReturnType<typeof useUi>['t']) {
  return ['commit', 'tarea', 'merge'].map((moment) => ({
    title: momentTitle(moment, t),
    hint: momentHint(moment, t) ?? '',
    rules: items.filter((item) => item.when === moment),
  }))
}

function pipelineMermaid(items: BoardItem[], t: ReturnType<typeof useUi>['t']): string {
  const nodes = pipelineRows(items, t).map((row) => {
    const body = row.rules.map((rule) => `${rule.id} ${rule.title}\\n${rule.command ?? ''}`).join('\\n')
    return `${row.title}["${row.title}\\n${row.hint}\\n${body}"]`
  })
  return `flowchart LR\n  ${nodes.join(' --> ')}`
}

function pipelineSvg(items: BoardItem[], t: ReturnType<typeof useUi>['t']): string {
  const rows = pipelineRows(items, t)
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

async function downloadPipelinePng(items: BoardItem[], t: ReturnType<typeof useUi>['t']) {
  await downloadSvgPng('pipeline.png', pipelineSvg(items, t))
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
  const adapters = resolveExportAdapters(defaultRegistry, data.items.map(boardItemToExport), destinations, { includeProposed: true, language: data.exportLanguage ?? 'es' })
  return adaptersForItem(defaultRegistry, destinations, item, adapters).map((adapter) => adapter.path)
}

function boardItemToExport(item: BoardItem): ExportItem {
  return {
    id: item.id,
    type: item.type,
    status: item.status,
    severity: itemSeverity(item),
    title: item.title,
    source: item.source,
    body: item.body ?? '',
    scope: item.scope,
    supersededBy: item.supersededBy,
  }
}

/** Generated files that cite this id inside their premisa block today. */
function generatedFilesWith(data: BoardData, id: string): string[] {
  const byDoc = data.exports?.byDoc
  if (!byDoc) return []
  const destinations = configuredDestinations({ destinations: data.destinations }, defaultRegistry)
  const adapters = resolveExportAdapters(defaultRegistry, data.items.map(boardItemToExport), destinations, { includeProposed: true, language: data.exportLanguage ?? 'es' })
  return adapters.filter((adapter) => byDoc[adapter.id]?.cited.includes(id)).map((adapter) => adapter.path)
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
  onOpenItem,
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
  onOpenItem: (id: string) => void
  onSendBack: (note: string) => Promise<boolean>
}) {
  const { t, lang } = useUi()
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
        <BackButton onClick={onBack}>{t('item.back')}</BackButton>
        <h1 className="mt-5 text-2xl font-semibold break-words sm:text-[28px]">{rejected.title}</h1>
        <Alert variant="error" className="mt-3 px-3 py-2">
          <AlertDescription>
            {t('item.unreadable', { id: rejected.id, line: rejected.line, field: rejected.field, message: rejected.message })}
          </AlertDescription>
        </Alert>
      </div>
    )
  }
  if (!item) return <p className="text-sm text-gray-500">{t('item.missing')}</p>
  return (
    <div>
      <BackButton onClick={onBack}>{typeTitle(lang, item.type)}</BackButton>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <IdPill id={item.id} />
            <ItemStatus item={item} onOpenItem={onOpenItem} />
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight break-words sm:text-[28px]">{item.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="touch" onClick={onEdit}>
            {t('review.edit')}
          </Button>
          {item.type === 'BR' || item.type === 'DT' ? (
            <Button variant="outline" size="touch" onClick={() => onOpenType(item.type)}>
              {t('item.diagram')}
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
              {t('item.sendBack')}
            </Button>
          ) : (
            <Button variant="outline" size="touch" onClick={() => onReview(item.id)}>
              <SquareCheck size={16} />
              {t('item.review')}
            </Button>
          )}
        </div>
      </div>

      {sendingBack && item.status === 'confirmado' ? (
        <Card asChild className="mt-5 border-gray-900 p-6"><section id="send-back-panel" aria-labelledby="send-back-title">
          <h2 id="send-back-title" className="font-semibold text-gray-900">
            {t('item.sendBackTitle', { id: item.id })}
          </h2>
          <p className="mt-1 text-sm text-gray-500">{t('item.sendBackBody')}</p>
          {generatedFilesWith(data, item.id).length > 0 ? (
            <div className="mt-4">
              <AmberNotice icon={<CircleAlert size={18} />}>
                {t(generatedFilesWith(data, item.id).length === 1 ? 'item.inFiles.one' : 'item.inFiles.many', { files: joinList(lang, generatedFilesWith(data, item.id)) })}
              </AmberNotice>
            </div>
          ) : null}
          <Label className="mt-4 font-normal text-gray-900" htmlFor="review-note">
            {t('item.reason')}
          </Label>
          <Textarea
            id="review-note"
            ref={noteRef}
            value={note}
            maxLength={2000}
            rows={3}
            placeholder={t('item.reasonPlaceholder')}
            className="mt-2 min-h-0 resize-y bg-white"
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSendingBack(false)
            }}
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="touch" onClick={() => setSendingBack(false)}>
              {t('review.cancel')}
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
              {t('item.sendBack')}
            </Button>
          </div>
        </section></Card>
      ) : null}
      <div className="@container mt-5 min-w-0">
      <div className="grid min-w-0 items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(16rem,280px)]">
        <div className="@container min-w-0 space-y-4">
          {item.when ? (
            <div className="grid min-w-0 gap-3 @md:grid-cols-2">
              <Card className="min-w-0 p-4"><p className="text-xs text-gray-400">{t('if')}</p><p className="mt-1 text-lg font-medium break-words">{item.when}</p></Card>
              <Card className="min-w-0 p-4"><p className="text-xs text-gray-400">{t('then')}</p><p className="mt-1 text-lg font-medium break-words">{item.then}</p></Card>
            </div>
          ) : null}
          <Card asChild className="@container min-w-0 p-4 text-sm"><section>
            <h2 className="mb-3 font-semibold">{t('item.details')}</h2>
            <SeverityDetail item={item} />
            <Detail label={t('field.scope')} value={scopeText(item.scope, lang)} />
            <Detail label={t('field.origin')} value={item.origin} />
            <Detail label={t('field.definition')} value={item.definition} />
            <Detail label={t('field.decision')} value={item.decision} />
            <Detail label={t('field.reason')} value={item.reason} />
            <Detail label={t('field.rejected')} value={item.rejectedAlternative} />
            <Detail label={t('field.flow')} value={item.flow ? (item.order ? t('br.step', { flow: item.flow, order: item.order }) : item.flow) : undefined} />
            <Detail label={t('field.layer')} value={item.layer} />
            {item.stance ? (
              <div className={detailRowClass}>
                <span className="text-gray-400">{t('field.stance')}</span>
                <StanceTag stance={item.stance} />
              </div>
            ) : null}
            <Detail label={t('field.command')} value={item.command} />
            <Detail label={t('field.appliesTo')} value={item.appliesTo?.join(', ')} />
            <Detail label={t('field.source')} value={item.sourcePreview ? `${PROJECT_DIR}/${item.sourcePreview.file}:${item.sourcePreview.focus}` : item.source} />
            <Detail label={t('field.file')} value={itemPath(item.id)} />
            <Detail label={t('field.reviewNote')} value={item.status === 'propuesto' ? item.reviewNote : undefined} />
            <Detail
              label={t('field.exportsTo')}
              value={
                item.supersededBy
                  ? t('field.nothingSuperseded')
                  : item.status === 'confirmado'
                    ? exportTargets(data, item).join(' · ') || undefined
                    : t('field.nothingProposed')
              }
            />
          </section></Card>
          {item.fields ? <Card asChild className="min-w-0 p-4"><section><FieldTable item={item} /></section></Card> : null}
          <Card asChild className={`min-w-0 scroll-mt-20 p-4 ${editing ? 'border-gray-900' : ''}`}><section ref={fileRef} id="archivo">
            {editing ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-100 px-3 py-2 text-sm">
                <span>
                  {t('item.editHint', { path: itemPath(item.id) })}
                </span>
                <Button variant="outline" size="touch" onClick={onEdited}>
                  {t('item.done')}
                </Button>
              </div>
            ) : null}
            <header className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">{t('item.fileTitle', { id: item.id })}</h2>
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
                {copied ? t('item.copied') : t('item.copy')}
              </Button>
            </header>
            <pre className="max-w-full min-w-0 overflow-x-auto rounded-lg bg-gray-100 px-4 py-3 text-xs leading-5 text-gray-900">{presentItemDocument(item.document, lang, item.type)}</pre>
          </section></Card>
        </div>
        <Card asChild className="min-w-0 p-4"><aside>
          <h2 className="mb-2 text-sm font-semibold">{t('item.related')}</h2>
          <ul className="space-y-2 text-sm">
            {(item.related ?? []).map((related) => (
              <li key={related} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1"><IdPill id={related} /> <span className="min-w-0 break-words">{titleOf(data, related)}</span></li>
            ))}
            {(item.relations ?? []).map((relation) => (
              <li key={relation.target} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1"><IdPill id={relation.target} /> <span className="min-w-0 break-words">{titleOf(data, relation.target)}</span></li>
            ))}
            {(item.related ?? []).length === 0 && (item.relations ?? []).length === 0 ? <li className="text-gray-400">{t('item.noRelated')}</li> : null}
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
  const { t } = useUi()
  const cell = 'px-0 pr-4 last:pr-0 py-1.5 align-top break-words whitespace-normal'
  return (
    <div className="mt-4 min-w-0">
      <h3 className="mb-2 text-sm font-semibold">{t('review.fields')}</h3>
      <Table className="w-full text-left text-sm">
        <TableHeader className="text-xs text-gray-400">
          <TableRow className="border-gray-100 hover:bg-transparent">
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>{t('review.fieldName')}</TableHead>
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>{t('review.fieldType')}</TableHead>
            <TableHead className={`h-auto text-inherit font-medium ${cell}`}>{t('review.fieldRule')}</TableHead>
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
  const { t } = useUi()
  const preview = item.sourcePreview
  const [openError, setOpenError] = useState<string | null>(null)
  useEffect(() => {
    setOpenError(null)
  }, [item.id])
  if (!preview) return null
  return (
    <div className="source-block mt-4 min-w-0">
      <div className="source-head">
        <p className="source-path min-w-0 break-all">{PROJECT_DIR}/{preview.file}:{preview.focus}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setOpenError(null)
            void apiFetch('/api/sources/open', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ path: preview.file }),
            }).catch(() => setOpenError(t('review.openSourceError')))
          }}
        >
          <ExternalLink size={14} />
          {t('review.openSource')}
        </Button>
      </div>
      {openError ? <p role="alert" className="px-4 py-2 text-sm text-alert-error-text">{openError}</p> : null}
      <pre id={`origen-${item.id}`} className="source-body max-w-full min-w-0 overflow-x-auto">
        {preview.lines.map((line) => {
          const focus = line.number === preview.focus
          return (
            <div key={line.number} className="source-line" {...(focus ? { 'data-folio-source-line': 'focus' } : {})}>
              {focus ? (
                <div className="source-line-gutter" data-folio-source-anchor="focus" aria-hidden="true" />
              ) : (
                <div className="source-line-gutter-sm" aria-hidden="true" />
              )}
              <span className="source-lineno">{line.number}</span>
              <span className="source-code">
                {focus ? (
                  <span className="folio-highlight-wrap" data-folio-highlight-measure="">
                    <span className="folio-highlight" data-folio-highlight="" aria-hidden="true" />
                    <span className="folio-highlight-text">{line.text}</span>
                  </span>
                ) : (
                  line.text
                )}
              </span>
            </div>
          )
        })}
      </pre>
    </div>
  )
}

/** Usar / Evitar of a pattern, in the confirmed and error colours of the palette. */
function StanceTag({ stance }: { stance: 'usar' | 'evitar' }) {
  const { t } = useUi()
  return stance === 'evitar' ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-error-soft px-1.5 py-0.5 text-xs font-medium text-status-error-text">
      <X size={12} strokeWidth={2.5} aria-hidden="true" /> {t('stance.avoidTitle')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-confirmed-soft px-1.5 py-0.5 text-xs font-medium text-status-confirmed-text">
      <Check size={12} strokeWidth={2.5} aria-hidden="true" /> {t('stance.useTitle')}
    </span>
  )
}

const detailRowClass =
  'grid grid-cols-1 gap-x-4 gap-y-1 border-t border-gray-100 py-2 first:border-t-0 @sm:grid-cols-[minmax(7.5rem,max-content)_minmax(0,1fr)]'

function SeverityDetail({ item }: { item: BoardItem }) {
  const { t } = useUi()
  return (
    <div className={detailRowClass}>
      <span className="text-gray-400">{t('field.severity')}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <SeverityTag severity={item.severity} />
        {item.severityMissing ? <span className="text-xs break-words text-gray-500">{t('field.severityMissing')}</span> : null}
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

function ReviewMeta({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <>
      <dt className="font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{value}</dd>
    </>
  )
}

function ReviewMetaSeverity({ item }: { item: BoardItem }) {
  const { t } = useUi()
  return (
    <>
      <dt className="font-medium text-muted-foreground">{t('field.severity')}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <SeverityTag severity={item.severity} />
        {item.severityMissing ? <span className="text-xs break-words text-muted-foreground">{t('field.severityMissing')}</span> : null}
      </dd>
    </>
  )
}



function ItemStatus({ item, onOpenItem }: { item: BoardItem; onOpenItem?: (id: string) => void }) {
  if (item.status === 'propuesto') return <StatusTag tone="propuesto" />
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <StatusTag tone="confirmado" />
      {item.supersededBy && onOpenItem ? <SupersededBadge id={item.supersededBy} onOpen={onOpenItem} /> : null}
    </span>
  )
}

function EmptyPanel({ children }: { children: string }) {
  return (
    <Card asChild className="px-4 py-6"><section>
      <EmptyNotice>{children}</EmptyNotice>
    </section></Card>
  )
}

function typeIntro(type: ItemType, total: number, confirmed: number, proposed: number, errors: number, t: ReturnType<typeof useUi>['t']): string {
  if (type === 'BR') return t('type.intro.BR', { total, confirmed, proposed })
  if (type === 'AR') {
    return proposed === 0
      ? t('type.intro.AR.all', { total, config: configPath() })
      : t('type.intro.AR', { total, confirmed, proposed, config: configPath() })
  }
  if (type === 'DT') return t('type.intro.DT', { total, confirmed, proposed })
  return t('type.intro.HR', { total, confirmed, errors })
}

function titleOf(data: BoardData, id: string): string {
  return data.items.find((item) => item.id === id)?.title ?? id
}

function itemFindings(data: BoardData, itemId: string, dismissed: Set<string>): FolioFinding[] {
  return (data.findings ?? []).filter((finding) => finding.itemId === itemId && !dismissed.has(findingKey(finding)))
}

function handleFolioAction(
  action: FolioActionId,
  finding: FolioFinding,
  options: { onOpenItem: (id: string) => void; onDismiss: (finding: FolioFinding) => void; rowId: string },
) {
  if (action === 'dismiss') {
    options.onDismiss(finding)
    return
  }
  if (action === 'open-item' && finding.itemId) {
    options.onOpenItem(finding.itemId)
    return
  }
  if (action === 'open-source-line') {
    document.getElementById(`origen-${options.rowId}`)?.scrollIntoView({ block: 'nearest' })
    return
  }
  if (action === 'mark-superseded') {
    document.querySelector<HTMLElement>(`[id^="supersede-${options.rowId}-"]`)?.focus()
  }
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
  const { t } = useUi()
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
        {all ? t('item.clearSelection') : t('item.selectAll')}
      </span>
    </Label>
  )
}

function RowCheckbox({ selection, id }: { selection: RowSelection; id: string }) {
  const { t } = useUi()
  return (
    <Label className="size-11 cursor-pointer justify-center" onClick={(event) => event.stopPropagation()}>
      <Checkbox aria-label={t('review.selectId', { id })} checked={selection.has(id)} onCheckedChange={() => selection.toggle(id)} />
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
  noun: ['br.selected.one', 'br.selected.many'] | ['ar.selected.one', 'ar.selected.many']
  actions: RowActions
}) {
  const { t } = useUi()
  if (selection.ids.size === 0) return null
  const confirmed = items.filter((item) => selection.has(item.id) && item.status === 'confirmado').map((item) => item.id)
  return (
    <div className="-mx-4 mb-2">
      <SelectionStrip
        actions={
          <>
            <Button variant="outline" size="touch" onClick={selection.clear}>
              {t('item.clearSelection')}
            </Button>
            <Button
              variant="outline" size="touch"
              disabled={actions.busy || confirmed.length === 0}
              title={confirmed.length === 0 ? t('item.onlyConfirmed') : undefined}
              onClick={() => {
                void actions.onSendBack(confirmed).then((ok) => {
                  if (ok) selection.clear()
                })
              }}
            >
              <SquareCheck size={16} />
              {t('item.sendBack')}
            </Button>
          </>
        }
      >
        {selection.ids.size} {t(selection.ids.size === 1 ? noun[0] : noun[1])}
      </SelectionStrip>
    </div>
  )
}

function ItemRowMenu({ item, actions }: { item: BoardItem; actions: RowActions }) {
  const { t } = useUi()
  return (
    <RowMenu
      label={t('item.actions', { id: item.id })}
      entries={[
        { label: t('item.open'), onSelect: () => actions.onOpenItem(item.id) },
        { label: t('review.edit'), onSelect: () => actions.onEdit(item.id) },
        'separator',
        item.status === 'confirmado'
          ? { label: t('item.sendBack'), icon: <SquareCheck size={16} />, disabled: actions.busy, onSelect: () => void actions.onSendBack([item.id]) }
          : { label: t('item.review'), icon: <SquareCheck size={16} />, onSelect: () => actions.onReview(item.id) },
      ]}
    />
  )
}

/** Current value of a status colour token, so exported SVGs match the palette on screen. */
