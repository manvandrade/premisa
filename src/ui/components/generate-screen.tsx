import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Check, Clock, Copy, FileText, Info, Settings } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { diffCounts, diffLines } from '../../core/diff-lines'
import { exportFileState, exportStaleness, type ExportFileState, type LeavingReason } from '../../core/export-staleness'
import { Badge } from '@/components/ui/badge'
import { itemSeverity } from '../../core/severity'
import { defaultRegistry } from '../../core/adapters'
import { adapterEnabled, configuredDestinations, type ExportAdapter, type ExportDestination } from '../../core/export-registry'
import { resolveExportAdapters, withOrphanAdapters } from '../../core/resolve-adapters'
import { configPath, PROJECT_DIR } from '../../core/paths'
import {
  exportItemCount,
  itemsForExport,
  keepsUserFile,
  markerInExportItem,
  renderExportFile,
  type ExportItem,
} from '../../core/render-export'
import { MissingContextNotice } from '@/components/notices'
import { ApiError, apiFetch } from '@/lib/api'
import { missingContext } from '@/lib/format'
import {
  adapterDetail,
  adapterHelp,
  adapterKept,
  adapterTitle,
  destinationAfterWrite,
  destinationDetailUi,
  joinList,
} from '@/i18n'
import { useUi } from '@/lib/language'
import { briefPath } from '../../core/paths'
import type { BoardData, BoardItem } from '@/lib/types'

/** Everything about destinations and files comes from the export registry. */
const registry = defaultRegistry
const DESTINATION: Record<string, ExportDestination> = Object.fromEntries(registry.destinations.map((destination) => [destination.id, destination]))

/** Short file list of a destination, e.g. "AGENTS.md · brief.md". */
function destinationFiles(id: string, destinations: Record<string, boolean>, adapters: readonly ExportAdapter[]): string {
  return adapters
    .filter((adapter) => {
      if (adapter.orphan) return false
      if (adapter.destination === id) {
        const companionOn = (adapter.alsoEnabledWith ?? []).some((other) => destinations[other])
        return destinations[id] || !companionOn
      }
      return adapter.alsoEnabledWith?.includes(id) === true
    })
    .map((adapter) => adapter.tab)
    .join(' · ')
}

type ExportFiles = Record<string, string | null>

export function GenerateScreen({
  data,
  onReview,
  onOpenSettings,
  onDestinationsSaved,
}: {
  data: BoardData
  onReview: () => void
  onOpenSettings: () => void
  onDestinationsSaved: () => void
}) {
  const { t, lang } = useUi()
  const destinationsKey = JSON.stringify(data.destinations ?? {})
  const destinations = useMemo(() => configuredDestinations({ destinations: data.destinations }, registry), [destinationsKey])
  const items = useMemo(() => data.items.map(toExportItem), [data.items])
  const adapters = useMemo(() => {
    const resolved = resolveExportAdapters(registry, items, destinations, {
      includeProposed: true,
      language: data.exportLanguage ?? 'es',
    })
    return withOrphanAdapters(resolved, orphanPaths(data, resolved), destinations, data.exportLanguage ?? 'es')
  }, [items, destinations, data])
  const ADAPTER: Record<string, ExportAdapter> = useMemo(() => Object.fromEntries(adapters.map((adapter) => [adapter.id, adapter])), [adapters])
  // Only files of destinations enabled in Ajustes, AGENTS.md first and Spec Kit last.
  const DOCS = useMemo(
    () => adapters.filter((adapter) => adapter.orphan === true || adapterEnabled(adapter, destinations)).map((adapter) => adapter.id),
    [adapters, destinations],
  )
  const disabledDestinations = registry.destinations.filter((destination) => !destinations[destination.id]).map((destination) => destination.id)
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(adapters.map((adapter) => [adapter.id, adapter.orphan !== true && adapterEnabled(adapter, destinations)])),
  )
  const [includeProposed, setIncludeProposed] = useState(false)
  const hasProposed = data.items.some((item) => item.status === 'propuesto' && !item.supersededBy)
  const exportingProposed = hasProposed && includeProposed
  // Empty until the user picks a tab: then the first file that needs writing is shown.
  const [tab, setTab] = useState<string>('')
  const [current, setCurrent] = useState<ExportFiles>({})
  // Until the files are read, every file would look new: show no state yet.
  const [filesLoaded, setFilesLoaded] = useState(false)
  const [writing, setWriting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  // "Después de escribir" tips of enabled destinations, in destination order.
  const tips = registry.destinations.flatMap((destination) =>
    destinations[destination.id] && destination.afterWrite ? [{ destination: destination.id, ...destination.afterWrite }] : [],
  )

  useEffect(() => {
    let alive = true
    apiFetch<ExportFiles>('/api/exports')
      .then((files) => {
        if (!alive) return
        setCurrent(normalizeFiles(files, adapters))
        setFilesLoaded(true)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [adapters])

  const product = data.product?.trim() ?? ''
  const exportContext = useMemo(
    () => ({
      ...(product ? { product } : {}),
      speckit: destinations.speckit !== false,
      agents: destinations.agents !== false,
      language: data.exportLanguage ?? 'es',
    }),
    [product, destinations, data.exportLanguage],
  )
  const selected = useMemo(() => itemsForExport(items, exportingProposed), [items, exportingProposed])
  const pending = useMemo(() => {
    const proposed = exportingProposed ? [] : data.items.filter((item) => item.status === 'propuesto').map((item) => item.id)
    const rejected = (data.rejected ?? []).map((item) => item.id)
    return [...proposed, ...rejected].sort((left, right) => left.localeCompare(right))
  }, [data.items, data.rejected, exportingProposed])

  const plans = useMemo(() => {
    return Object.fromEntries(
      DOCS.map((doc) => {
        const rendered = renderExportFile(ADAPTER[doc]!, items, current[doc] ?? null, exportingProposed, exportContext)
        if (!rendered.ok) return [doc, { ok: false as const }]
        const lines = diffLines(current[doc] ?? '', rendered.content)
        const state = exportFileState(current[doc], rendered.content)
        const kept = keepsUserFile(ADAPTER[doc]!, current[doc] ?? null)
        return [doc, { ok: true as const, lines, ...diffCounts(lines), count: exportItemCount(ADAPTER[doc]!, selected, exportContext), state, kept }]
      }),
    ) as Record<
      string,
      { ok: false } | { ok: true; lines: ReturnType<typeof diffLines>; added: number; removed: number; count: number; state: ExportFileState; kept: boolean }
    >
  }, [DOCS, items, current, exportingProposed, selected, exportContext])

  // Ids that are in a generated file today and would leave it on the next write.
  const leaving = useMemo(() => {
    const staleness = exportStaleness(data.items, current, { registry: { destinations: registry.destinations, adapters }, context: exportContext })
    return Object.fromEntries(
      DOCS.map((doc) => [doc, exportingProposed ? (staleness.byDoc[doc]?.leaving ?? []).filter((entry) => entry.reason !== 'proposed') : (staleness.byDoc[doc]?.leaving ?? [])]),
    ) as Record<string, { id: string; reason: LeavingReason }[]>
  }, [DOCS, data.items, current, exportingProposed, exportContext])
  const backToReview = new Set(DOCS.flatMap((doc) => leaving[doc].filter((entry) => entry.reason === 'proposed').map((entry) => entry.id)))

  const stateOf = (doc: string): ExportFileState | null => {
    const plan = plans[doc]
    return filesLoaded && plan?.ok ? plan.state : null
  }
  const selectedDocs = DOCS.filter((doc) => checked[doc] && ADAPTER[doc]?.orphan !== true)
  // Only files that would change count for the button; current ones are skipped by the server anyway.
  const toWrite = selectedDocs.filter((doc) => stateOf(doc) !== 'current')
  const firstPending = DOCS.find((doc) => stateOf(doc) === 'stale') ?? DOCS.find((doc) => stateOf(doc) === 'new')
  const blocked =
    selectedDocs.some((doc) => !plans[doc].ok) ||
    items.some((item) => !item.supersededBy && markerInExportItem(item) && (exportingProposed || item.status === 'confirmado'))
  const activeTab = DOCS.includes(tab) ? tab : (firstPending ?? DOCS[0])
  const active = activeTab ? plans[activeTab] : null

  async function writeFiles() {
    if (toWrite.length === 0 || writing || blocked) return
    setWriting(true)
    setNotice(null)
    try {
      const result = await apiFetch<{ written: string[] }>('/api/exports', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ files: toWrite, includeProposed: exportingProposed }),
      })
      setCurrent(normalizeFiles(await apiFetch<ExportFiles>('/api/exports'), adapters))
      setNotice(
        result.written.length === 0
          ? t('generate.alreadyCurrent')
          : result.written.length === 1
            ? t('generate.wrote.one')
            : t('generate.wrote.many', { count: result.written.length }),
      )
    } catch (error) {
      setNotice(writeError(error, t))
    } finally {
      setWriting(false)
    }
  }

  function copyCommand(command: string) {
    void navigator.clipboard.writeText(command).then(() => {
      setCopied(command)
      window.setTimeout(() => setCopied((current) => (current === command ? null : current)), 1500)
    })
  }

  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{t('generate.title')}</h1>
        <div className="mt-5">
          <MissingContextNotice />
        </div>
      </div>
    )
  }

  // Asked once, before anything else: which files premisa may write. Older boards without the flag skip it.
  if (data.destinationsChosen === false) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{t('generate.title')}</h1>
        <DestinationChoice suggested={data.suggestedDestinations ?? destinations} onSaved={onDestinationsSaved} />
      </div>
    )
  }

  if (DOCS.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{t('generate.title')}</h1>
        <Card asChild className="mt-5 px-6 py-12 sm:py-16"><section className="flex flex-col items-center text-center">
          <span className="grid size-12 place-items-center rounded-full bg-gray-100 text-gray-500">
            <FileText size={20} />
          </span>
          <h2 className="mt-4 text-base font-semibold text-gray-900">{t('generate.noDestinations')}</h2>
          <p className="mt-1 max-w-sm text-sm leading-6 text-gray-500">
            {t('generate.noDestinationsBody')}
          </p>
          <ul className="mt-6 w-full max-w-sm divide-y divide-gray-100 rounded-lg border border-gray-200 text-left">
            {disabledDestinations.map((key) => (
              <li key={key} className="flex items-center justify-between gap-4 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-gray-900">{DESTINATION[key]!.label}</span>
                  <span className="block truncate font-mono text-xs text-gray-400">{destinationFiles(key, destinations, adapters)}</span>
                </span>
                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">{t('generate.offBadge')}</span>
              </li>
            ))}
          </ul>
          <Button className="mt-6" onClick={onOpenSettings}>
            <Settings />
            {t('generate.enableSettings')}
          </Button>
        </section></Card>
      </div>
    )
  }

  const nothingToExport = data.items.length === 0 && (data.rejected ?? []).length === 0

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{t('generate.title')}</h1>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-gray-500">
        {exportingProposed ? t('generate.withProposed') : t('generate.confirmedOnly')}{' '}
        {t('generate.diffHint')}
      </p>

      {nothingToExport ? <p className="mt-4 text-sm text-gray-500">{t('generate.nothing')}</p> : null}

      {pending.length > 0 ? (
        <Alert variant="notice" role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl">
          <p className="flex flex-wrap items-center gap-2 text-sm text-gray-900">
            <Clock size={16} className="text-notice-icon" />
            <span>
              {t(pending.length === 1 ? 'generate.pending.one' : 'generate.pending.many', { count: pending.length })}
            </span>
            {pending.map((id) => (
              <span key={id} className="inline-flex items-center gap-1">
                <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs font-medium text-gray-600">{id}</span>
                {backToReview.has(id) ? <span className="text-xs text-diff-del-text">{t('generate.backToReview')}</span> : null}
              </span>
            ))}
          </p>
          <Button variant="outline" className="shrink-0 bg-white" onClick={onReview}>
            {t('generate.reviewFirst')}
          </Button>
        </Alert>
      ) : null}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-2">
        <Card asChild className="p-4"><section>
          <Collapsible>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t('generate.destinations')}</h2>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon" className="size-7 text-gray-400 hover:text-gray-900 data-[state=open]:text-gray-900" aria-label={t('generate.whatGoes')} title={t('generate.whatGoes')}>
                  <Info size={16} />
                </Button>
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent className="mt-2 rounded-lg bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-600">
              <p className="font-medium text-gray-900">{t('generate.whatGoes')}</p>
              <ul className="mt-1.5 space-y-1.5">
                {DOCS.filter((doc) => ADAPTER[doc]!.help).map((doc) => (
                  <li key={doc}>
                    <span className="font-medium text-gray-900">{ADAPTER[doc]!.tab}</span>: {adapterHelp(lang, doc, ADAPTER[doc]!.help ?? '')}
                  </li>
                ))}
              </ul>
              <p className="mt-2">{t('generate.oneFile')}</p>
            </CollapsibleContent>
          </Collapsible>
          <div className="mt-2 divide-y divide-gray-100">
            {DOCS.map((doc) => {
              const plan = plans[doc]
              const label = ADAPTER[doc]!
              return (
                <div key={doc} className="flex gap-3 py-3">
                  <Checkbox
                    id={`export-${doc}`}
                    className="mt-0.5"
                    checked={checked[doc]}
                    onCheckedChange={(value) => setChecked((current) => ({ ...current, [doc]: value === true }))}
                  />
                  <Label htmlFor={`export-${doc}`} className="block min-w-0 flex-1 cursor-pointer font-normal leading-normal">
                    {/* Title and diff on one row; the diff never shrinks, the title wraps. State goes with the detail, never squeezed next to the title. */}
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-sm leading-snug font-medium text-balance break-words">{adapterTitle(lang, doc, label.title)}</span>
                      <span className="shrink-0 pt-px">
                        {!plan.ok ? (
                          <span className="text-xs whitespace-nowrap text-status-error-text">{t('generate.broken')}</span>
                        ) : filesLoaded && plan.kept ? (
                          <span className="text-xs whitespace-nowrap text-gray-400">{t('generate.kept')}</span>
                        ) : (
                          <DiffStat added={plan.added} removed={plan.removed} />
                        )}
                      </span>
                    </span>
                    {label.path !== label.title ? <span className="mt-0.5 block truncate font-mono text-xs text-gray-400" title={label.path}>{label.path}</span> : null}
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                      <FileStateBadge state={stateOf(doc)} />
                      <span>
                        {adapterDetail(lang, doc, label.detail)}
                        {label.holdsItems === false ? null : ` · ${plan.ok ? countLabel(plan.count, t) : '—'}`}
                      </span>
                    </span>
                    {filesLoaded && plan.ok && plan.kept ? <span className="mt-1 block text-xs text-gray-500">{keptText(label, lang)}</span> : null}
                    {data.exports?.byDoc[doc]?.edited && stateOf(doc) === 'stale' ? (
                      <span className="mt-1 block text-xs text-amber-800">{t('generate.edited')}</span>
                    ) : null}
                    {leaving[doc].map((entry) => (
                      <span key={entry.id} className="mt-0.5 block text-xs text-diff-del-text">
                        {t('generate.leaving', { id: entry.id, reason: t(leavingReasonKey(entry.reason)) })}
                      </span>
                    ))}
                    {ADAPTER[doc]?.orphan ? (
                      <Button
                        variant="outline"
                        className="mt-2 h-7 px-2 text-xs"
                        onClick={(event) => {
                          event.preventDefault()
                          if (!window.confirm(t('generate.orphanConfirm', { path: ADAPTER[doc]!.path }))) return
                          void apiFetch('/api/exports/orphan', {
                            method: 'POST',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({ path: ADAPTER[doc]!.path, confirm: true }),
                          }).then(() => apiFetch<ExportFiles>('/api/exports').then((files) => setCurrent(normalizeFiles(files, adapters))))
                        }}
                      >
                        {t('generate.orphanDelete')}
                      </Button>
                    ) : null}
                  </Label>
                </div>
              )
            })}
          </div>
          {hasProposed ? (
            <div className="flex items-center gap-3 border-t border-gray-100 pt-3">
              <Switch id="include-proposed" checked={includeProposed} onCheckedChange={setIncludeProposed} />
              <Label htmlFor="include-proposed" className="cursor-pointer font-normal text-gray-900">
                {t('generate.includeProposed')}
              </Label>
            </div>
          ) : null}
        </section></Card>
        {disabledDestinations.length > 0 ? (
          <p className="px-1 text-xs text-gray-400">
            {t(disabledDestinations.length === 1 ? 'generate.off.one' : 'generate.off.many', { names: joinList(lang, disabledDestinations.map((key) => DESTINATION[key]!.label)) })} ·{' '}
            <Button variant="link" className="h-auto p-0 text-xs font-normal text-gray-600 underline underline-offset-2 hover:text-gray-900" onClick={onOpenSettings}>
              {t('generate.changeSettings')}
            </Button>
          </p>
        ) : null}
        </div>

        <Card asChild className="flex min-w-0 flex-col"><section>
          <Tabs value={activeTab ?? ''} onValueChange={setTab} className="gap-0">
          <div className="flex items-end gap-5 overflow-x-auto border-b border-gray-200 px-4">
            <TabsList variant="line" aria-label={t('generate.previewTabs')} className="gap-5 p-0 group-data-[orientation=horizontal]/tabs:h-auto">
              {DOCS.map((doc) => (
                <TabsTrigger
                  key={doc}
                  value={doc}
                  className="h-auto flex-none cursor-pointer rounded-none px-0 pt-3 pb-2 font-normal text-gray-500 group-data-[orientation=horizontal]/tabs:after:bottom-0 hover:text-gray-900 data-[state=active]:font-medium data-[state=active]:text-gray-900"
                >
                  {ADAPTER[doc]!.tab}
                  {stateOf(doc) === 'stale' || stateOf(doc) === 'new' ? (
                    <span className={`inline-block size-1.5 rounded-full ${stateOf(doc) === 'stale' ? 'bg-amber-500' : 'bg-gray-400'}`} aria-label={stateOf(doc) === 'stale' ? t('generate.stale') : t('generate.new')} />
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
            <span className="ml-auto hidden shrink-0 self-center pt-1 text-xs text-gray-400 sm:inline">{t('generate.preview')}</span>
          </div>
          <TabsContent value={activeTab ?? ''} className="max-h-[440px] overflow-auto py-3 font-mono text-[13px] leading-6 text-gray-900">
            {active?.ok && filesLoaded && active.kept && activeTab ? (
              <p className="mb-3 border-b border-gray-100 px-4 pb-3 font-sans text-sm text-gray-500">{keptText(ADAPTER[activeTab]!, lang)}</p>
            ) : null}
            {active?.ok ? (
              active.lines.map((line, index) => (
                <div
                  key={`${line.kind}-${index}`}
                  className={`whitespace-pre border-l-2 px-4 ${
                    line.kind === 'add' ? 'border-diff-add-border bg-diff-add' : line.kind === 'del' ? 'border-diff-del-border bg-diff-del' : 'border-transparent'
                  }`}
                >
                  <span className={`select-none ${line.kind === 'add' ? 'text-diff-add-text' : line.kind === 'del' ? 'text-diff-del-text' : ''}`}>
                    {line.kind === 'add' ? '+ ' : line.kind === 'del' ? '- ' : '  '}
                  </span>
                  {line.text === '' ? ' ' : line.text}
                </div>
              ))
            ) : (
              <p className="px-4 text-sm text-status-error-text">{t('generate.brokenFile')}</p>
            )}
          </TabsContent>
          </Tabs>
          <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              {notice ? <p className="mb-1 text-xs text-gray-700">{notice}</p> : null}
              <p className="text-xs text-gray-400">{t('generate.markersHint')}</p>
            </div>
            <Button className="w-full shrink-0 justify-center pointer-coarse:h-11 sm:w-auto" disabled={writing || toWrite.length === 0 || blocked} onClick={() => void writeFiles()}>
              <FileText size={15} />
              {writing ? t('generate.writing') : filesLoaded && selectedDocs.length > 0 && toWrite.length === 0 ? t('generate.allCurrent') : writeLabel(toWrite.length, t)}
            </Button>
          </div>
        </section></Card>
      </div>

      {tips.length > 0 ? (
        <Card asChild className="mt-4 p-4"><section>
          <h2 className="font-semibold">{t('generate.after')}</h2>
          {tips.map((tip, index) => (
            <div key={tip.destination} className={index === 0 ? 'mt-1' : 'mt-4'}>
              <p className="text-sm text-gray-500">{destinationAfterWrite(lang, tip.destination, tip.text)}</p>
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white">
                <code className="min-w-0 font-mono break-all">{tip.command}</code>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={copied === tip.command ? t('item.copied') : t('generate.copyCommand')}
                  className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  onClick={() => copyCommand(tip.command)}
                >
                  {copied === tip.command ? <Check size={16} /> : <Copy size={16} />}
                </Button>
              </div>
            </div>
          ))}
        </section></Card>
      ) : null}
    </div>
  )
}

/** First visit to Generar: the user picks the destinations, preselected from what the repo has. */
function DestinationChoice({ suggested, onSaved }: { suggested: Record<string, boolean>; onSaved: () => void }) {
  const { t, lang } = useUi()
  const [chosen, setChosen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(registry.destinations.map((destination) => [destination.id, suggested[destination.id] === true])),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const none = registry.destinations.every((destination) => !chosen[destination.id])
  // CLAUDE.md only imports AGENTS.md: without it the import points nowhere.
  const dangling = chosen.claude === true && chosen.agents !== true

  async function save() {
    if (none || saving) return
    setSaving(true)
    setError(null)
    try {
      await apiFetch('/api/destinations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ destinations: chosen }),
      })
      onSaved()
    } catch {
      setError(t('generate.saveDestError'))
      setSaving(false)
    }
  }

  return (
    <Card asChild className="mt-5 max-w-2xl p-5 sm:p-6">
      <section aria-labelledby="destination-choice-title">
        <h2 id="destination-choice-title" className="text-base font-semibold text-gray-900">
          {t('generate.chooseTitle')}
        </h2>
        <p className="mt-1 text-sm leading-6 text-gray-500">
          {t('generate.chooseBody')}
        </p>
        <ul className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
          {registry.destinations.map((destination) => (
            <li key={destination.id} className="flex gap-3 px-3.5 py-3">
              <Checkbox
                id={`destination-${destination.id}`}
                className="mt-0.5"
                checked={chosen[destination.id] === true}
                onCheckedChange={(value) => setChosen((current) => ({ ...current, [destination.id]: value === true }))}
              />
              <Label htmlFor={`destination-${destination.id}`} className="block min-w-0 flex-1 cursor-pointer font-normal leading-normal">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">{destination.label}</span>
                  {destination.recommended ? <Badge variant="secondary">{t('generate.recommended')}</Badge> : null}
                </span>
                <span className="mt-0.5 block text-xs text-gray-500">{destinationDetailUi(lang, destination.id, destination.detail, briefPath())}</span>
                <span className="mt-0.5 block truncate font-mono text-xs text-gray-400">{destinationFiles(destination.id, chosen, resolveExportAdapters(registry, [], chosen, { includeProposed: true }))}</span>
                {destination.detect && suggested[destination.id] ? (
                  <span className="mt-1 block text-xs text-gray-500">{t('generate.suggested', { paths: destination.detect.join(lang === 'en' ? ' or ' : ' o ') })}</span>
                ) : null}
              </Label>
            </li>
          ))}
        </ul>
        {dangling ? <p className="mt-3 text-xs text-warning-text">{t('generate.dangling')}</p> : null}
        {error ? <p className="mt-3 text-sm text-alert-error-text">{error}</p> : null}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-gray-400">{none ? t('generate.chooseOne') : t('generate.savedIn', { path: configPath() })}</p>
          <Button className="w-full justify-center pointer-coarse:h-11 sm:w-auto" disabled={none || saving} onClick={() => void save()}>
            {saving ? t('review.saving') : t('generate.saveContinue')}
          </Button>
        </div>
      </section>
    </Card>
  )
}

/** Same rule as the board: stale when writing would change a file that already exists. */
function FileStateBadge({ state }: { state: ExportFileState | null }) {
  const { t } = useUi()
  if (state === null || state === 'current') return null
  return <Badge variant={state}>{t(state === 'stale' ? 'generate.state.stale' : 'generate.state.new')}</Badge>
}

function DiffStat({ added, removed }: { added: number; removed: number }) {
  const { t } = useUi()
  if (added === 0 && removed === 0) return <span className="text-xs whitespace-nowrap text-gray-400">{t('generate.current')}</span>
  return (
    <span className="shrink-0 text-xs font-medium whitespace-nowrap tabular-nums">
      {added > 0 ? <span className="text-diff-add-text">+{added}</span> : null}
      {added > 0 && removed > 0 ? ' ' : null}
      {removed > 0 ? <span className="text-diff-del-text">-{removed}</span> : null}
    </span>
  )
}

/** Why an existing file is left alone (CLAUDE.md written by the user). */
function keptText(adapter: ExportAdapter, lang: ReturnType<typeof useUi>['lang']): string {
  return adapterKept(lang, adapter.id, adapter.keepUserFile?.note ?? '')
}

function countLabel(count: number, t: ReturnType<typeof useUi>['t']): string {
  return t(count === 1 ? 'generate.count.one' : 'generate.count.many', { count })
}

function writeLabel(count: number, t: ReturnType<typeof useUi>['t']): string {
  if (count === 1) return t('generate.write.one')
  return t('generate.write.many', { count })
}

function writeError(error: unknown, t: ReturnType<typeof useUi>['t']): string {
  if (error instanceof ApiError && error.code === 'missing-context') {
    return t('generate.error.missing', { dir: PROJECT_DIR })
  }
  if (error instanceof ApiError && error.code === 'invalid-markers') {
    return t('generate.error.markers')
  }
  if (error instanceof ApiError && error.code === 'destination-disabled') {
    return t('generate.error.disabled')
  }
  if (error instanceof ApiError && error.code === 'marker-in-content') {
    return t('generate.error.markerInContent')
  }
  return t('generate.error.write')
}

function toExportItem(item: BoardItem): ExportItem {
  return {
    id: item.id,
    type: item.type,
    status: item.status,
    severity: itemSeverity(item),
    title: item.title,
    source: item.source,
    body: item.body ?? '',
    when: item.when,
    then: item.then,
    appliesTo: item.appliesTo,
    flow: item.flow,
    order: item.order,
    related: item.related,
    layer: item.layer,
    kind: item.kind,
    stance: item.stance,
    command: item.command,
    fields: item.fields,
    relations: item.relations,
    decision: item.decision,
    reason: item.reason,
    rejectedAlternative: item.rejectedAlternative,
    definition: item.definition,
    supersededBy: item.supersededBy,
    scope: item.scope,
  }
}

function leavingReasonKey(reason: LeavingReason): 'generate.leaving.proposed' | 'generate.leaving.moved' | 'generate.leaving.removed' | 'generate.leaving.superseded' {
  if (reason === 'proposed') return 'generate.leaving.proposed'
  if (reason === 'moved') return 'generate.leaving.moved'
  if (reason === 'superseded') return 'generate.leaving.superseded'
  return 'generate.leaving.removed'
}

function normalizeFiles(value: ExportFiles, adapters: readonly ExportAdapter[]): ExportFiles {
  return Object.fromEntries(adapters.map((adapter) => [adapter.id, typeof value?.[adapter.id] === 'string' ? value[adapter.id]! : null]))
}

function orphanPaths(data: BoardData, resolved: readonly ExportAdapter[]): string[] {
  const current = new Set(resolved.map((adapter) => adapter.path))
  const paths: string[] = []
  for (const [id, doc] of Object.entries(data.exports?.byDoc ?? {})) {
    if (doc.orphan) {
      const adapter = resolved.find((entry) => entry.id === id)
      if (adapter) paths.push(adapter.path)
    }
  }
  // Board staleness lists leftover files by adapter id; recover the path from the id when needed.
  for (const id of Object.keys(data.exports?.byDoc ?? {})) {
    if (!data.exports?.byDoc[id]?.orphan) continue
    if (id === 'grok-build') paths.push('.cursor/rules/premisa.mdc')
    else if (id.startsWith('grok-build-')) paths.push(`.cursor/rules/premisa-${id.slice('grok-build-'.length)}.mdc`)
    else if (id.startsWith('copilot-')) paths.push(`.github/instructions/premisa-${id.slice('copilot-'.length)}.instructions.md`)
  }
  return [...new Set(paths.filter((entry) => !current.has(entry)))]
}
