import { Check, ChevronRight, History, Plus, X } from 'lucide-react'
import { Fragment } from 'react'
import { cardinalityLabel, matchesQuery, missingContext, relativeTime } from '@/lib/format'
import { MissingContextNotice } from '@/components/notices'
import type { ActivityEntry, BoardData, BoardItem, ItemIssue, ItemType } from '@/lib/types'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']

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

const momentLabel: Record<string, string> = {
  commit: 'Commit',
  tarea: 'Tarea',
  merge: 'Merge',
}

const outlineButton =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e4e4e1] bg-white px-3 py-2 text-sm font-medium text-[#1a1a1a] hover:bg-stone-50'
const card = 'rounded-xl border border-[#e7e7e4] bg-white'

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
}) {
  const counts = data ? countBoard(data) : null
  const missing = data ? missingContext(data.issues) : false

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#1a1a1a]">{data?.project ?? 'Tablero'}</h1>
          {counts && !missing ? (
            <p className="mt-1 text-sm text-[#6f6f6d]">
              {counts.total === 0
                ? 'Todavía no hay ítems en .context.'
                : `${counts.confirmed} de ${counts.total} ${counts.total === 1 ? 'ítem confirmado' : 'ítems confirmados'}.`}
              {counts.waiting > 0
                ? ` ${counts.waiting} ${counts.waiting === 1 ? 'espera' : 'esperan'} revisión antes de generar los archivos.`
                : ''}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={outlineButton} onClick={onAdd}>
            <Plus size={16} />
            Agregar contexto
          </button>
          <button type="button" className={outlineButton} onClick={onGenerate}>
            Generar archivos
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {error ? <ErrorNotice message={error} /> : null}
        {!error && loading ? <p className="text-sm text-[#6f6f6d]">Cargando contexto…</p> : null}
        {!error && data && missing ? <MissingContextNotice /> : null}
        {!error && data && counts && !missing ? (
          <BoardContent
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
}: {
  data: BoardData
  counts: Counts
  query: string
  confirmError: string | null
  onReview: (id?: string) => void
  onOpenType: (type: ItemType) => void
}) {
  const visible = data.items.filter((item: any) => matchesQuery(item, query))
  const review = reviewRows(data, visible, query)

  return (
    <>
      {confirmError ? <ErrorNotice message={confirmError} /> : null}

      <section className={`${card} flex flex-wrap items-center gap-6 px-5 py-4`}>
        <div className="min-w-[88px]">
          <p className="text-[32px] leading-none font-semibold tracking-tight text-[#1a1a1a]">
            {counts.confirmed}/{counts.total}
          </p>
          <p className="mt-1 text-sm text-[#6f6f6d]">confirmados</p>
        </div>
        <div className="flex min-w-[320px] flex-1 items-center gap-4">
          <ProgressBar counts={counts} />
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6f6f6d]">
            <Legend swatch="bg-[#1a1a1a]" label={`Confirmado ${counts.confirmed}`} />
            <Legend swatch="bg-[#e8b031]" label={`Propuesto ${counts.proposed}`} />
            <Legend swatch="bg-[#d64545]" label={`Con error ${counts.errors}`} />
          </div>
        </div>
        <dl className="flex shrink-0 gap-6 text-sm">
          <Stat label="Con fuente" value={`${counts.traced}/${data.items.length}`} />
          <Stat label="Tipos" value={String(counts.typeCount)} />
          <Stat label="Destinos" value="Spec Kit · AGENTS.md" />
        </dl>
      </section>

      {review.length > 0 ? (
        <section id="revision" className="rounded-xl border border-[#f0e2bf] bg-[#fff8ea] px-4 py-3">
          <div className="mb-2 flex items-center gap-2">
            <span className="grid size-5 place-items-center rounded-full border border-[#e6d3a4] text-xs text-[#9a7b32]">!</span>
            <h2 className="text-sm font-medium text-[#1a1a1a]">Requiere tu revisión</h2>
            <span className="grid min-w-5 place-items-center rounded-full bg-[#1a1a1a] px-1.5 text-[11px] font-semibold text-white">
              {review.length}
            </span>
            <button
              type="button"
              className="ml-auto cursor-pointer text-sm font-medium text-[#1a1a1a] underline-offset-2 hover:underline"
              onClick={() => onReview()}
            >
              Ir a Revisión
            </button>
          </div>
          <ul>
            {review.map((row) => (
              <li key={row.key} className="flex items-center gap-3 border-t border-[#f3e6c8] py-3 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <IdPill id={row.id} />
                    <span className="text-sm font-semibold text-[#1a1a1a]">{row.title}</span>
                    <StatusTag tone={row.tone} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#8a8a88]">{row.meta}</p>
                </div>
                <button type="button" className={outlineButton} onClick={() => onReview(row.id)}>
                  {row.tone === 'error' ? 'Ver error' : 'Revisar'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-[#1a1a1a]">Contexto por tipo</h2>
          <p className="text-sm text-[#8a8a88]">
            {counts.typeCount} {counts.typeCount === 1 ? 'tipo' : 'tipos'} · {visible.length}{' '}
            {visible.length === 1 ? 'ítem' : 'ítems'}
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {types.map((type) => (
            <TypeCard
              key={type}
              type={type}
              items={data.items.filter((item: { type: any }) => item.type === type)}
              visible={visible.filter((item: { type: any }) => item.type === type)}
              extra={(data.rejected ?? []).filter((item: { type: any }) => item.type === type).length}
              layers={data.layers}
              querying={query.trim().length > 0}
              onOpen={() => onOpenType(type)}
            />
          ))}
        </div>
      </section>

      <Activity entries={data.activity ?? []} />
    </>
  )
}

function ProgressBar({ counts }: { counts: Counts }) {
  if (counts.total === 0) return <div className="h-2.5 min-w-[160px] flex-1 rounded-full bg-[#f2f2f0]" />
  const columns = [counts.confirmed, counts.proposed, counts.errors].filter((count) => count > 0).join('fr ') + 'fr'
  return (
    <div className="grid h-2.5 min-w-[160px] flex-1 gap-1" style={{ gridTemplateColumns: columns }}>
      {counts.confirmed > 0 ? <div className="rounded-full bg-[#1a1a1a]" /> : null}
      {counts.proposed > 0 ? <div className="rounded-full bg-[#e8b031]" /> : null}
      {counts.errors > 0 ? <div className="rounded-full bg-[#d64545]" /> : null}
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
  onOpen,
}: {
  type: ItemType
  items: BoardItem[]
  visible: BoardItem[]
  layers: string[]
  querying: boolean
  extra: number
  onOpen: () => void
}) {
  const confirmed = items.filter((item) => item.status === 'confirmado').length
  return (
    <article className={`${card} p-4`}>
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <TypeBadge type={type} />
          <h3 className="truncate text-sm font-semibold text-[#1a1a1a]">{typeTitle[type]}</h3>
          <span className="text-xs text-[#8a8a88]">
            {confirmed}/{items.length + extra}
          </span>
        </div>
        <button type="button" className="shrink-0 cursor-pointer text-sm font-medium text-[#1a1a1a] underline underline-offset-2" onClick={onOpen}>
          Ver vista
        </button>
      </header>
      {visible.length === 0 && !(type === 'AR' && layers.length > 0) ? (
        <p className="text-sm text-[#8a8a88]">{querying ? 'Ningún ítem coincide con la búsqueda.' : 'Todavía no hay ítems de este tipo.'}</p>
      ) : null}
      {type === 'BR' && visible.length > 0 ? <RulePreview items={visible} /> : null}
      {type === 'AR' && (visible.length > 0 || layers.length > 0) ? <LayerPreview items={visible} layers={layers} /> : null}
      {type === 'DT' && visible.length > 0 ? <EntityPreview items={visible} /> : null}
      {type === 'HR' && visible.length > 0 ? <QualityPreview items={visible} /> : null}
    </article>
  )
}

function RulePreview({ items }: { items: BoardItem[] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-[#8a8a88]">
        <tr>
          <th className="pb-2 font-medium">ID</th>
          <th className="pb-2 font-medium">Si</th>
          <th className="pb-2 font-medium">Entonces</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} className="border-t border-[#f2f2f0] align-top">
            <td className="py-2 pr-3 whitespace-nowrap">
              <IdPill id={item.id} />
            </td>
            <td className="py-2 pr-3 text-[#1a1a1a]">{item.when}</td>
            <td className="py-2 text-[#1a1a1a]">{item.then}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LayerPreview({ items, layers }: { items: BoardItem[]; layers: string[] }) {
  const used = new Set(items.map((item) => item.layer).filter((layer): layer is string => Boolean(layer)))
  return (
    <div>
      {layers.length > 0 ? (
        <div className="flex items-center gap-2">
          {layers.map((layer, index) => {
            const focused = index === Math.floor((layers.length - 1) / 2)
            return (
              <Fragment key={layer}>
                {index > 0 ? <ChevronRight size={16} className="shrink-0 text-[#b0b0ae]" /> : null}
                <span
                  className={`flex h-12 min-w-0 flex-1 items-center justify-center rounded-xl px-3 text-sm font-medium ${
                    focused
                      ? 'border-2 border-[#1a1a1a] text-[#1a1a1a]'
                      : used.has(layer)
                        ? 'border border-[#e4e4e1] text-[#1a1a1a]'
                        : 'border border-[#e4e4e1] text-[#8a8a88]'
                  }`}
                >
                  {layer}
                </span>
              </Fragment>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-[#8a8a88]">Sin capas en la configuración.</p>
      )}
      {items.some((item) => item.stance) ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {items
            .filter((item) => item.stance)
            .map((item) => (
              <li
                key={item.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                  item.stance === 'usar' ? 'border-[#d9ead3] text-[#3f6212]' : 'border-[#f3d0d0] text-[#9f1239]'
                }`}
              >
                {item.stance === 'usar' ? <Check size={13} /> : <X size={13} />}
                {item.stance === 'usar' ? 'Usar' : 'Evitar'}: {item.title}
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  )
}

function EntityPreview({ items }: { items: BoardItem[] }) {
  const nodes = entityNodes(items)
  const pending = items.some((item) => item.status === 'propuesto')
  return (
    <div>
      <div className="flex items-center gap-3">
        {nodes.map((node) => (
          <Fragment key={node.item.id}>
            {node.link ? <span className="shrink-0 text-[13px] text-[#8a8a88]">{node.link}</span> : null}
            <span
              className={`flex h-12 min-w-0 flex-1 items-center justify-center rounded-xl px-3 text-sm font-medium text-[#1a1a1a] ${
                node.item.status === 'propuesto'
                  ? 'border border-dashed border-[#d4a04a] bg-[#fff8e8]'
                  : 'border border-[#e4e4e1] bg-white'
              }`}
            >
              {node.item.title}
            </span>
          </Fragment>
        ))}
      </div>
      {pending ? <p className="mt-3 text-xs text-[#8a8a88]">Borde punteado: entidad propuesta, falta confirmarla.</p> : null}
    </div>
  )
}

function QualityPreview({ items }: { items: BoardItem[] }) {
  const moments = ['commit', 'tarea', 'merge'].filter((moment) => items.some((item) => item.when === moment))
  return (
    <div className="flex items-stretch gap-2">
      {moments.map((moment) => (
        <div key={moment} className="min-w-0 flex-1 rounded-xl border border-[#e4e4e1] px-3 py-2.5">
          <p className="text-xs text-[#8a8a88]">{momentLabel[moment]}</p>
          <ul className="mt-1">
            {items
              .filter((item) => item.when === moment)
              .map((item) => (
                <li key={item.id} className="text-sm font-semibold leading-5 text-[#1a1a1a]">
                  {qualityPreviewLabel(item)}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Activity({ entries }: { entries: ActivityEntry[] }) {
  return (
    <section className={`${card} px-4 py-3`}>
      <header className="flex items-center justify-between gap-3 py-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1a1a1a]">
          <History size={15} />
          Actividad reciente
        </h2>
        <span className="text-xs text-[#8a8a88]">desde git log</span>
      </header>
      {entries.length === 0 ? <p className="border-t border-[#f2f2f0] py-3 text-sm text-[#8a8a88]">Git todavía no tiene cambios de contexto.</p> : null}
      <ul>
        {entries.map((entry) => (
          <li key={`${entry.at}-${entry.summary}`} className="flex items-baseline justify-between gap-4 border-t border-[#f2f2f0] py-3 text-sm">
            <span className="text-[#1a1a1a]">{entry.summary}</span>
            <span className="shrink-0 text-xs text-[#8a8a88]">{relativeTime(entry.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function IdPill({ id }: { id: string }) {
  return <span className="inline-block rounded bg-[#f3f3f1] px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-[#5c5c5a]">{id}</span>
}

function TypeBadge({ type }: { type: ItemType }) {
  return <span className="rounded bg-[#f3f3f1] px-1.5 py-0.5 text-[11px] font-semibold text-[#5c5c5a]">{type}</span>
}

function StatusTag({ tone }: { tone: 'propuesto' | 'error' }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs font-medium ${
        tone === 'error' ? 'bg-[#fde8e8] text-[#b42318]' : 'bg-[#fbf3dc] text-[#9a6b12]'
      }`}
    >
      {tone === 'error' ? 'Con error' : 'Propuesto'}
    </span>
  )
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2 rounded-sm ${swatch}`} />
      {label}
    </span>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-[#8a8a88]">{label}</dt>
      <dd className="mt-0.5 font-medium text-[#1a1a1a]">{value}</dd>
    </div>
  )
}

function ErrorNotice({ message }: { message: string }) {
  return <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">{message}</p>
}

type ReviewRow = {
  key: string
  id: string
  title: string
  meta: string
  tone: 'propuesto' | 'error'
  item?: BoardItem
}

function reviewRows(data: BoardData, visible: BoardItem[], query: string): ReviewRow[] {
  const rows: ReviewRow[] = []

  for (const item of visible) {
    const itemIssues = data.issues.filter((issue) => issueItemId(issue.file) === item.id)
    if (itemIssues.length > 0) {
      rows.push({
        key: item.id,
        id: item.id,
        title: item.title,
        meta: itemIssues.map(issueLine).join(' · '),
        tone: 'error',
        item,
      })
    } else if (item.status === 'propuesto') {
      rows.push({
        key: item.id,
        id: item.id,
        title: item.title,
        meta: `${typeSingular[item.type]} · propuesto por tu agente · ${sourceFileLine(item.source)}`,
        tone: 'propuesto',
        item,
      })
    }
  }

  if (query.trim().length > 0) return rows

  const known = new Set(data.items.map((item) => item.id))
  const seen = new Set<string>()
  for (const issue of data.issues) {
    if (issue.code === 'missing-context') continue
    const id = issueItemId(issue.file)
    const key = id ?? issue.file
    if ((id && known.has(id)) || seen.has(key)) continue
    seen.add(key)
    const related = data.issues.filter((entry) => (issueItemId(entry.file) ?? entry.file) === key)
    rows.push({
      key,
      id: id ?? '—',
      title: id ?? fileName(issue.file),
      meta: related.map(issueLine).join(' · '),
      tone: 'error',
    })
  }

  return rows.sort((left, right) => {
    if (left.tone !== right.tone) return left.tone === 'propuesto' ? -1 : 1
    return left.id.localeCompare(right.id)
  })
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
  for (const extra of linked.slice(1)) {
    nodes.push({ item: extra.target, link: extra.cardinality === '1-N' ? 'N:1' : cardinalityLabel(extra.cardinality) })
  }
  const used = new Set(nodes.map((node) => node.item.id))
  for (const item of items) if (!used.has(item.id)) nodes.push({ item })
  return nodes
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

function issueLine(issue: ItemIssue): string {
  return `${issue.message} · ${fileName(issue.file)}, línea ${issue.line}`
}

function fileName(file: string): string {
  return file.replaceAll('\\', '/').split('/').pop() ?? file
}

function sourceFileLine(source: string): string {
  const match = /^(?:sources\/)?(.+?)#L([1-9]\d*)$/.exec(source)
  if (!match) return source
  return `${match[1]}:${match[2]}`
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
