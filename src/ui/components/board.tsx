import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { IdPill, SupersededBadge, TypeBadge } from '@/components/item-badges'
import { ArrowRight, Check, Clock, GitCommitHorizontal, GitMerge, ListChecks, Plus, X, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { matchesQuery, missingContext, relativeTime } from '@/lib/format'
import { EntityPreviewDiagram } from '@/components/entity-preview'
import { FittedPreview, PreviewRow, PreviewSection } from '@/components/fitted-preview'
import { LayerStack } from '@/components/layer-stack'
import { MissingContextNotice } from '@/components/notices'
import { attention, matchesQuery as matchesAttention, proposedSources, type AttentionRow } from '@/lib/attention'
import { previewRelations } from '@/lib/entity-preview-layout'
import { typeTitle } from '@/i18n'
import { useUi } from '@/lib/language'
import type { BoardData, BoardItem, ItemIssue, ItemType } from '@/lib/types'
import { PROJECT_DIR } from '../../core/paths'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']

export function Board({
  data,
  error,
  loading,
  query,
  confirmError,
  onAdd,
  onReview,
  onOpenType,
  onGenerate,
  pendingId = null,
  onConfirm = () => {},
  onDiscard = () => {},
  onOpenItem = () => {},
}: {
  data: BoardData | null
  error: string | null
  loading: boolean
  query: string
  confirmError: string | null
  onAdd: () => void
  onReview: (id?: string) => void
  onOpenType: (type: ItemType) => void
  onGenerate: () => void
} & ReviewActions) {
  const { t } = useUi()
  const counts = data ? countBoard(data) : null
  const missing = data ? missingContext(data.issues) : false

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight break-words text-gray-900 sm:text-[28px]">{data?.project ?? t('nav.board')}</h1>
          {counts && !missing ? (
            <p className="mt-1 text-sm text-gray-500">
              {counts.total === 0
                ? t('board.empty', { dir: PROJECT_DIR })
                : t(counts.total === 1 ? 'board.confirmed.one' : 'board.confirmed.many', { confirmed: counts.confirmed, total: counts.total })}
              {counts.waiting > 0
                ? t(counts.waiting === 1 ? 'board.waiting.one' : 'board.waiting.many', { count: counts.waiting })
                : ''}
            </p>
          ) : null}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button variant="outline" onClick={onAdd}>
            <Plus size={16} />
            {t('nav.add')}
          </Button>
          <Button variant="outline" onClick={onGenerate}>
            {t('nav.generate')}
          </Button>
        </div>
      </div>

      <div className="motion-stagger mt-5 space-y-4">
        {error ? <ErrorNotice message={error} /> : null}
        {!error && loading && !data ? <BoardSkeleton /> : null}
        {!error && data && missing ? <MissingContextNotice /> : null}
        {!error && data && counts && !missing ? (
          <BoardContent
            onGenerate={onGenerate}
            pendingId={pendingId}
            onConfirm={onConfirm}
            onDiscard={onDiscard}
            onOpenItem={onOpenItem}
            data={data}
            counts={counts}
            query={query}
            confirmError={confirmError}
            onReview={onReview}
            onOpenType={onOpenType}
          />
        ) : null}
      </div>
    </div>
  )
}

type Counts = {
  confirmed: number
  proposed: number
  errors: number
  waiting: number
  total: number
  traced: number
  typeCount: number
}

function BoardContent({
  data,
  counts,
  query,
  confirmError,
  onReview,
  onOpenType,
  onGenerate,
  ...actions
}: {
  data: BoardData
  counts: Counts
  query: string
  confirmError: string | null
  onReview: (id?: string) => void
  onOpenType: (type: ItemType) => void
  onGenerate: () => void
} & Required<ReviewActions>) {
  const { t, lang } = useUi()
  const visible = data.items.filter((item: any) => matchesQuery(item, query))
  const review = pendingRows(data, query, lang)
  const [heights, setHeights] = useState<Partial<Record<ItemType, number>>>({})
  const measure = (type: ItemType, height: number) =>
    setHeights((current) => (Math.abs((current[type] ?? -1) - height) < 1 ? current : { ...current, [type]: height }))

  return (
    <>
      {confirmError ? <ErrorNotice message={confirmError} /> : null}

      <div className="@container">
        <Card asChild className="grid gap-x-6 gap-y-4 px-4 py-4 sm:px-5 @lg:grid-cols-[auto_minmax(0,1fr)] @4xl:flex @4xl:flex-wrap @4xl:items-center"><section>
        <div className="min-w-[88px] shrink-0">
          <p className="text-[32px] leading-none font-semibold tracking-tight text-gray-900 tabular-nums">
            {counts.confirmed}/{counts.total}
          </p>
          <p className="mt-1 text-sm text-gray-500">{t('board.confirmedLegend')}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 @md:flex-row @md:items-center @md:gap-4 @4xl:min-w-[16rem]">
          <ProgressBar counts={counts} />
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
            <Legend swatch="bg-status-confirmed" label={t('board.legend.confirmed', { count: counts.confirmed })} />
            <Legend swatch="bg-status-proposed" label={t('board.legend.proposed', { count: counts.proposed })} />
            <Legend swatch="bg-status-error" label={t('board.legend.error', { count: counts.errors })} />
          </div>
        </div>
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-3 border-t border-gray-100 pt-4 text-sm @sm:flex @sm:flex-wrap @lg:col-span-2 @4xl:col-span-1 @4xl:w-auto @4xl:shrink-0 @4xl:border-t-0 @4xl:pt-0">
          <Stat label={t('board.withSource')} value={`${counts.traced}/${data.items.length}`} />
          <Stat label={t('board.types')} value={String(counts.typeCount)} />
          <div>
            <dt className="text-xs text-gray-400">{t('board.generated')}</dt>
            <dd className="mt-0.5 font-medium text-gray-900">
              {data.exports?.stale ? (
                <Button variant="link" size="auto" className="text-warning-text underline" onClick={onGenerate}>
                  {t('board.stale')}
                </Button>
              ) : Object.values(data.exports?.byDoc ?? {}).some((doc) => doc.generated) ? (
                t('board.current')
              ) : (
                t('board.ungenerated')
              )}
            </dd>
          </div>
        </dl>
        </section></Card>
      </div>

      {review.length > 0 ? <PendingReview rows={review} data={data} onReview={onReview} {...actions} /> : null}

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-gray-900">{t('board.byType')}</h2>
          <p className="text-sm text-gray-400">
            {t(counts.typeCount === 1 ? 'board.typeCount.one' : 'board.typeCount.many', { count: counts.typeCount })} · {t(visible.length === 1 ? 'board.itemCount.one' : 'board.itemCount.many', { count: visible.length })}
          </p>
        </div>
        <div className="motion-stagger grid gap-3 lg:grid-cols-2">
          {types.map((type) => (
            <TypeCard
              key={type}
              type={type}
              fitted={fittedType(type, heights)}
              onMeasure={(height) => measure(type, height)}
              items={data.items.filter((item: { type: any }) => item.type === type)}
              visible={visible.filter((item: { type: any }) => item.type === type)}
              extra={(data.rejected ?? []).filter((item: { type: any }) => item.type === type).length}
              layers={data.layers}
              querying={query.trim().length > 0}
              onOpen={() => onOpenType(type)}
              onOpenItem={actions.onOpenItem}
            />
          ))}
        </div>
      </section>
    </>
  )
}

/** Placeholder with the board's real shape, so nothing jumps when the data arrives. */
function BoardSkeleton() {
  const { t } = useUi()
  return (
    <div className="space-y-4" aria-busy="true" aria-label={t('load.loading')}>
      <Card className="flex flex-wrap items-center gap-6 px-4 py-4 sm:px-5">
        <div className="space-y-2">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="h-2.5 min-w-[160px] flex-1 rounded-full" />
        <Skeleton className="h-4 w-48" />
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1, 2, 3].map((key) => (
          <Card key={key} className="space-y-3 p-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-8" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="h-3.5 w-2/3" />
          </Card>
        ))}
      </div>
      <p className="sr-only">{t('load.loading')}</p>
    </div>
  )
}

function ProgressBar({ counts }: { counts: Counts }) {
  if (counts.total === 0) return <div className="h-2.5 w-full min-w-0 @md:w-auto @md:min-w-[120px] @md:flex-1 rounded-full bg-gray-100" />
  const columns = [counts.confirmed, counts.proposed, counts.errors].filter((count) => count > 0).join('fr ') + 'fr'
  return (
    <div className="grid h-2.5 w-full min-w-0 origin-left animate-bar-grow gap-1 transition-[grid-template-columns] duration-700 ease-premium @md:w-auto @md:min-w-[120px] @md:flex-1" style={{ gridTemplateColumns: columns }}>
      {counts.confirmed > 0 ? <div className="rounded-full bg-status-confirmed" /> : null}
      {counts.proposed > 0 ? <div className="rounded-full bg-status-proposed" /> : null}
      {counts.errors > 0 ? <div className="rounded-full bg-status-error" /> : null}
    </div>
  )
}

function TypeCard({
  type,
  items,
  visible,
  layers,
  querying,
  extra,
  fitted,
  onMeasure,
  onOpen,
  onOpenItem,
}: {
  type: ItemType
  items: BoardItem[]
  visible: BoardItem[]
  layers: string[]
  querying: boolean
  extra: number
  fitted: boolean
  onMeasure: (height: number) => void
  onOpen: () => void
  onOpenItem: (id: string) => void
}) {
  const { t, lang } = useUi()
  const confirmed = items.filter((item) => item.status === 'confirmado').length
  const empty = visible.length === 0 && !(type === 'AR' && layers.length > 0)
  return (
    <Card asChild className={`flex min-w-0 flex-col p-4 ${type === 'AR' ? 'motion-none' : ''}`}><article>
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <TypeBadge type={type} />
          <h3 className="truncate text-sm font-semibold text-gray-900">{typeTitle(lang, type)}</h3>
          <span className="text-xs text-gray-400">
            {confirmed}/{items.length + extra}
          </span>
        </div>
        <Button variant="link" size="auto" className="text-gray-900 underline" onClick={onOpen}>
          {t('board.view')}
        </Button>
      </header>
      <FittedPreview
        fitted={fitted && !empty}
        stretch={type === 'HR' || type === 'DT'}
        moreLabel={moreLabel(type, visible.length, t)}
        onOpen={onOpen}
        onMeasure={onMeasure}
      >
        {empty ? (
          <p className="text-sm text-gray-400">{querying ? t('board.noMatch') : t('board.noItemsType')}</p>
        ) : null}
        {type === 'BR' && visible.length > 0 ? <RulePreview items={visible} onOpenItem={onOpenItem} /> : null}
        {type === 'AR' && !empty ? <LayerPreview items={visible} layers={layers} onOpenItem={onOpenItem} /> : null}
        {type === 'DT' && visible.length > 0 ? <EntityPreview items={visible} onOpenItem={onOpenItem} /> : null}
        {type === 'HR' && visible.length > 0 ? <QualityPreview items={visible} onOpenItem={onOpenItem} /> : null}
      </FittedPreview>
    </article></Card>
  )
}

/** Cards share rows two by two. The diagram never scrolls; elsewhere the taller card yields. */
const rowPartner: Record<ItemType, ItemType> = { BR: 'AR', AR: 'BR', DT: 'HR', HR: 'DT' }

function fittedType(type: ItemType, heights: Partial<Record<ItemType, number>>): boolean {
  if (type === 'DT') return false
  if (type === 'HR') return true
  const own = heights[type] ?? 0
  const partner = heights[rowPartner[type]] ?? 0
  return own > partner + 1
}

function moreLabel(type: ItemType, count: number, t: ReturnType<typeof useUi>['t']): string {
  if (type === 'AR') return t('board.more.AR', { count })
  if (type === 'DT') return t('board.more.DT', { count })
  return t('board.more.rules', { count })
}

function RulePreview({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const { t } = useUi()
  return (
    <div className="@container">
      <ul className="divide-y divide-gray-100 @md:hidden">
        {items.map((item) => (
          <li key={item.id} className="py-2.5 text-sm first:pt-0">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <IdPill id={item.id} />
              {item.supersededBy ? <SupersededBadge id={item.supersededBy} onOpen={onOpenItem} /> : null}
            </span>
            <p className="mt-1.5 text-gray-900">
              <span className="text-xs text-gray-400">{t('if')} </span>
              {item.when}
            </p>
            <p className="mt-0.5 text-gray-900">
              <span className="text-xs text-gray-400">{t('then')} </span>
              {item.then}
            </p>
          </li>
        ))}
      </ul>
      <Table className="hidden w-full text-left text-sm @md:table">
        <TableHeader className="text-xs text-gray-400">
          <TableRow className="border-gray-100 hover:bg-transparent">
            <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('br.id')}</TableHead>
            <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('if')}</TableHead>
            <TableHead className="h-auto px-0 text-inherit pb-2 font-medium">{t('then')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id} className="border-gray-100 hover:bg-transparent align-top">
              <TableCell className="p-0 whitespace-normal py-2 pr-3 whitespace-nowrap">
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <IdPill id={item.id} />
                  {item.supersededBy ? <SupersededBadge id={item.supersededBy} onOpen={onOpenItem} /> : null}
                </span>
              </TableCell>
              <TableCell className="p-0 whitespace-normal py-2 pr-3 text-gray-900">{item.when}</TableCell>
              <TableCell className="p-0 whitespace-normal py-2 text-gray-900">{item.then}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function LayerPreview({ items, layers, onOpenItem }: { items: BoardItem[]; layers: string[]; onOpenItem: (id: string) => void }) {
  const { t } = useUi()
  if (layers.length === 0) return <p className="text-sm text-gray-400">{t('board.noLayers')}</p>
  return (
    <>
      <LayerStack layers={layers} items={items} collapsible />
      <SupersededList items={items} onOpenItem={onOpenItem} />
    </>
  )
}

function EntityPreview({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const { t } = useUi()
  const pending = items.some((item) => item.status === 'propuesto')
  const related = previewRelations(items).length > 0
  return (
    <div className="flex flex-1 flex-col">
      <EntityPreviewDiagram items={items} />
      {pending || related ? (
        <p className="mt-auto flex pt-3 flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
          {related ? <span>{t('board.cardinality')}</span> : null}
          {pending ? <span>{t('board.proposedEntity')}</span> : null}
        </p>
      ) : null}
      <SupersededList items={items} onOpenItem={onOpenItem} />
    </div>
  )
}

function QualityPreview({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const { t } = useUi()
  const moments = ['commit', 'tarea', 'merge'].filter((moment) => items.some((item) => item.when === moment))
  return (
    <div className="@container flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-2 @2xl:flex-row">
        {moments.map((moment) => (
          <PreviewSection
            key={moment}
            icon={momentIcon[moment] ?? ListChecks}
            label={t(moment === 'tarea' ? 'moment.tarea' : moment === 'merge' ? 'moment.merge' : 'moment.commit')}
            count={items.filter((item) => item.when === moment).length}
            className="last:flex-1 @2xl:flex-1 @2xl:basis-0"
          >
            {items
              .filter((item) => item.when === moment)
              .map((item) => {
                const label = qualityPreviewLabel(item)
                return (
                  <PreviewRow
                    key={item.id}
                    proposed={item.status === 'propuesto'}
                    title={item.title}
                    label={label}
                    detail={item.command && item.command !== label ? item.command : null}
                  />
                )
              })}
          </PreviewSection>
        ))}
      </div>
      <SupersededList items={items} onOpenItem={onOpenItem} />
    </div>
  )
}

function SupersededList({ items, onOpenItem }: { items: BoardItem[]; onOpenItem: (id: string) => void }) {
  const superseded = items.filter((item) => item.supersededBy)
  if (superseded.length === 0) return null
  return (
    <ul className="mt-3 space-y-1">
      {superseded.map((item) => (
        <li key={item.id} className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-gray-500">
          <IdPill id={item.id} />
          <SupersededBadge id={item.supersededBy!} onOpen={onOpenItem} />
        </li>
      ))}
    </ul>
  )
}

const momentIcon: Record<string, LucideIcon> = {
  commit: GitCommitHorizontal,
  tarea: ListChecks,
  merge: GitMerge,
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`size-2 rounded-sm ${swatch}`} />
      {label}
    </span>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-gray-900">{value}</dd>
    </div>
  )
}

function ErrorNotice({ message }: { message: string }) {
  return (
    <Alert variant="error" className="px-3 py-2">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

type ReviewActions = {
  pendingId?: string | null
  onConfirm?: (id: string) => void
  onDiscard?: (id: string) => void
  onOpenItem?: (id: string) => void
}

const PENDING_LIMIT = 5

/** Same rows as the Review screen: errors first, since they block generating the files. */
function pendingRows(data: BoardData, query: string, lang: ReturnType<typeof useUi>['lang']): AttentionRow[] {
  return attention(data, lang)
    .filter((row) => matchesAttention(row, query))
    .sort((left, right) => (left.tone === right.tone ? left.id.localeCompare(right.id) : left.tone === 'error' ? -1 : 1))
}

function PendingReview({
  rows,
  data,
  onReview,
  pendingId,
  onConfirm,
  onDiscard,
  onOpenItem,
}: { rows: AttentionRow[]; data: BoardData; onReview: (id?: string) => void } & Required<ReviewActions>) {
  const { t, lang } = useUi()
  const sources = proposedSources(rows)
  const errors = rows.filter((row) => row.tone === 'error').length
  const latest = rows
    .map((row) => row.item?.modifiedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1)
  const shown = rows.slice(0, PENDING_LIMIT)
  const hidden = rows.length - shown.length
  const facts = [
    sources.length > 0 ? (
      <span key="source">
        {t('board.fromSource')}<code className="font-mono">{sources[0]}</code>
        {sources.length > 1 ? t(sources.length === 2 ? 'board.moreSources.one' : 'board.moreSources.many', { count: sources.length - 1 }) : ''}
      </span>
    ) : null,
    latest ? <span key="time">{relativeTime(latest, new Date(), lang)}</span> : null,
    errors > 0 ? <span key="errors">{t('board.withError', { count: errors })}</span> : null,
  ].filter(Boolean)

  return (
    <Card asChild className="overflow-hidden"><section id="revision">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
        <Clock size={20} className="shrink-0 self-center text-status-proposed-text" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-gray-900">{t('board.pending')}</h2>
            <span className="grid min-w-6 place-items-center rounded-md bg-status-proposed px-1.5 py-0.5 text-[11px] leading-4 font-normal text-status-proposed-text tabular-nums">
              {rows.length}
            </span>
          </div>
          {facts.length > 0 ? (
            <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm text-gray-500">
              {facts.map((fact, index) => (
                <span key={index} className="inline-flex gap-1.5">
                  {index > 0 ? <span aria-hidden="true">·</span> : null}
                  {fact}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <Button size="lg" className="w-full sm:w-auto" onClick={() => onReview(rows[0]?.id)}>
          {t('board.startReview')}
          <ArrowRight aria-hidden="true" />
        </Button>
      </header>
      <ul className="border-t border-gray-100">
        {shown.map((row) => (
          <PendingRow
            key={row.id}
            row={row}
            detail={row.tone === 'error' ? errorDetail(row, data, t) : null}
            busy={pendingId === row.id || pendingId === '*'}
            onReview={() => onReview(row.id)}
            onConfirm={() => onConfirm(row.id)}
            onDiscard={() => onDiscard(row.id)}
            onOpenFile={() => (row.item || data.rejected?.some((item) => item.id === row.id) ? onOpenItem(row.id) : onReview(row.id))}
          />
        ))}
      </ul>
      {hidden > 0 ? (
        <Button
          variant="ghost"
          size="auto"
          className="w-full gap-1 rounded-none border-t border-gray-100 px-5 py-3 text-gray-900 hover:bg-gray-50 active:scale-100"
          onClick={() => onReview(shown.at(-1)?.id)}
        >
          {t(hidden === 1 ? 'board.remaining.one' : 'board.remaining.many', { count: hidden })}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      ) : null}
    </section></Card>
  )
}

function PendingRow({
  row,
  detail,
  busy,
  onReview,
  onConfirm,
  onDiscard,
  onOpenFile,
}: {
  row: AttentionRow
  detail: ReactNode
  busy: boolean
  onReview: () => void
  onConfirm: () => void
  onDiscard: () => void
  onOpenFile: () => void
}) {
  const { t } = useUi()
  const error = row.tone === 'error'
  const line = row.item ? /#L(\d+)/.exec(row.item.source)?.[1] : null
  const confirmable = !error && Boolean(row.item)
  return (
    <li
      className={`group flex animate-soft-in flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-5 py-3 last:border-b-0 ${
        error ? 'bg-status-error-soft/60' : 'hover:bg-gray-50 focus-within:bg-gray-50'
      }`}
    >
      <Button
        variant="surface"
        size="auto"
        className="min-w-0 flex-1 shrink items-start gap-3"
        onClick={onReview}
      >
        <span className={`mt-[7px] size-2.5 shrink-0 rounded-full ${error ? 'bg-status-error' : 'bg-status-proposed'}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <IdPill id={row.id} />
            <span className="text-[14px] font-semibold text-gray-900">{row.title}</span>
            <span className="text-sm text-gray-400">{row.kind}</span>
            <span className="sr-only">{error ? t('board.srError') : t('board.srReview')}</span>
          </span>
          {detail ? <span className="mt-1 block text-sm text-alert-error-text">{detail}</span> : null}
        </span>
      </Button>
      {error ? (
        <Button variant="outline" className="ml-auto" onClick={onOpenFile}>
          {t('board.openFile')}
        </Button>
      ) : (
        <div className="ml-auto flex items-center gap-3">
          {line ? <span className="font-mono text-sm text-gray-400">:{line}</span> : null}
          {confirmable ? (
            <div className="hidden items-center gap-2 group-focus-within:flex group-hover:flex pointer-coarse:flex">
              <IconButton label={t('board.confirmId', { id: row.id })} disabled={busy} onClick={onConfirm}>
                <Check size={16} />
              </IconButton>
              <IconButton label={t('board.discardId', { id: row.id })} disabled={busy} onClick={onDiscard}>
                <X size={16} />
              </IconButton>
            </div>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('board.reviewId', { id: row.id })}
            className={`text-gray-500 hover:bg-transparent hover:text-gray-900 ${confirmable ? 'group-focus-within:hidden group-hover:hidden pointer-coarse:hidden' : ''}`}
            onClick={onReview}
            tabIndex={-1}
          >
            <ArrowRight size={16} />
          </Button>
        </div>
      )}
    </li>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="outline" size="icon" aria-label={label} title={label.split(' ')[0]} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  )
}

/** What is wrong, without the file name: the header already says where the items come from. */
function errorDetail(row: AttentionRow, data: BoardData, t: ReturnType<typeof useUi>['t']): ReactNode {
  const rejected = data.rejected?.find((item) => item.id === row.id)
  if (rejected?.field === 'when' && rejected.value) {
    return (
      <>
        {t('board.invalidMoment')}<code className="font-mono">{rejected.value}</code>{t('board.useMoments', { line: rejected.line })}
      </>
    )
  }
  if (rejected) return t('board.messageLine', { message: rejected.message, line: rejected.line })
  return row.meta
}

export function countBoard(data: BoardData): Counts {
  const flagged = flaggedIds(data.issues)
  let confirmed = 0
  let proposed = 0
  for (const item of data.items) {
    if (flagged.has(item.id)) continue
    if (item.status === 'propuesto') proposed += 1
    else confirmed += 1
  }
  const orphans = [...flagged].filter((id) => !data.items.some((item) => item.id === id)).length
  const errors = data.items.filter((item) => flagged.has(item.id)).length + orphans
  const typeCount = types.filter((type) => data.summary.byType[type] > 0).length
  return {
    confirmed,
    proposed,
    errors,
    waiting: proposed + errors,
    total: data.items.length + orphans,
    traced: data.items.filter((item) => item.traced).length,
    typeCount,
  }
}

export function flaggedIds(issues: ItemIssue[]): Set<string> {
  return new Set(issues.map((issue) => issueItemId(issue.file)).filter((id): id is string => id !== null))
}

function issueItemId(file: string): string | null {
  return /([A-Z]{2}-\d{3})\.md$/.exec(file.replaceAll('\\', '/'))?.[1] ?? null
}

function qualityPreviewLabel(item: BoardItem): string {
  const command = item.command?.replace(/^(?:npx|pnpm|npm)\s+/, '') ?? ''
  if (command === 'premisa check') return command
  const percent = /(\d+)\s*%/.exec(item.title)
  if (!percent) return item.title
  const name = item.title
    .replace(/\s+de tests\b/i, '')
    .replace(/\s*mínima\b/i, '')
    .replace(/\s*[≥:]\s*\d+\s*%/, '')
    .trim()
    .split(/\s+/)[0]
  return name ? `${name} ≥ ${percent[1]}%` : `≥ ${percent[1]}%`
}
