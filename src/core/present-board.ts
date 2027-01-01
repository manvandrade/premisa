import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { buildIndex } from './build-index'
import { exportStaleness, type ExportStaleness } from './export-staleness'
import { readExportFiles } from './write-exports'
import { blockEdited, readLock } from './export-lock'
import { itemToExport, renderExportFile } from './render-export'
import { inspectSourceRef, runCheck, type Issue } from './check'
import { loadConfig } from './config'
import { defaultRegistry } from './adapters'
import { adapterEnabled, configuredDestinations, destinationsChosen, type Destinations } from './export-registry'
import { resolveExportAdapters, withOrphanAdapters } from './resolve-adapters'
import { suggestedDestinations } from './suggest-destinations'
import { DEFAULT_ID_PREFIXES, readIdPrefixes, type IdPrefixes } from './id-prefixes'
import { projectDir } from './paths'
import type { Item } from './item'
import { loadContext, type LoadedItem } from './load-context'
import { readReviewer, type Reviewer } from './read-reviewer'
import { itemSeverity, type Scope, type Severity } from './severity'
import { DEFAULT_LANGUAGE, exportLanguage, resolveLanguage, type SupportedLanguage } from './i18n'
import { presentIssueMessage } from './present-issue'
import { presentFolioFinding, runFolio, type PresentedFolioFinding } from './folio'

export type BoardViewItem = {
  id: string
  type: Item['type']
  title: string
  status: Item['status']
  /** Resolved: an item without severity reads as should. */
  severity: Severity
  /** The file has no severity key; review shows a notice. */
  severityMissing?: true
  scope?: Scope
  origin?: string
  source: string
  modifiedAt: string
  traced: boolean
  when?: string
  then?: string
  appliesTo?: string[]
  flow?: string
  order?: number
  related?: string[]
  supersededBy?: string
  layer?: string
  kind?: 'capa' | 'patron'
  stance?: 'usar' | 'evitar'
  decision?: string
  reason?: string
  rejectedAlternative?: string
  definition?: string
  command?: string
  body?: string
  document?: string
  fields?: { name: string; type: string; rule?: string }[]
  relations?: { target: string; cardinality: string }[]
  sourcePreview?: SourcePreview
  reviewNote?: string
}

export type SourcePreview = {
  file: string
  focus: number
  lines: { number: number; text: string }[]
}

export type RejectedItem = {
  id: string
  type: Item['type'] | null
  title: string
  field: string
  value?: string
  line: number
  message: string
  command?: string
}

export type { Destinations } from './export-registry'

export type { IdPrefixes }

export type BoardView = {
  project: string
  layers: string[]
  language: string
  /** Language of generated export labels. Missing config language stays Spanish. */
  exportLanguage: SupportedLanguage
  /** Producto text from config.yml ('' when unset). */
  product: string
  destinations: Destinations
  /** False until config.yml lists the destinations: Generar asks once. */
  destinationsChosen: boolean
  /** What the repo suggests (.specify/, CLAUDE.md…), to preselect when asking. */
  suggestedDestinations: Destinations
  idPrefixes: IdPrefixes
  items: BoardViewItem[]
  issues: Issue[]
  findings: PresentedFolioFinding[]
  rejected: RejectedItem[]
  reviewer: Reviewer
  exports: ExportStaleness
  summary: {
    byType: Record<Item['type'], number>
    byStatus: Record<Item['status'], number>
  }
}

export function presentBoard(root: string): BoardView {
  const loaded = loadContext(root)
  const check = runCheck(root)
  const folio = runFolio(root)
  const config = loadConfig(root)
  const items = loaded.items.map((entry) => toView(root, entry))
  const destinations: Destinations = configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, defaultRegistry)
  const index = buildIndex(loaded.items.map((entry) => entry.item))
  const knownFiles = new Set(loaded.items.map((entry) => entry.file))
  const language = config.ok ? configuredLanguage(config.config as Record<string, unknown>) : DEFAULT_LANGUAGE
  const lang = resolveLanguage(language)
  const exportedLanguage = exportLanguage(config.ok ? config.config.language : undefined)

  return {
    project: config.ok ? configuredName(config.config as Record<string, unknown>, projectName(root, lang)) : projectName(root, lang),
    layers: config.ok ? config.config.layers : [],
    language,
    exportLanguage: exportedLanguage,
    product: config.ok ? (config.config.product ?? '').trim() : '',
    destinations,
    destinationsChosen: config.ok && destinationsChosen(config.config as Record<string, unknown>),
    suggestedDestinations: suggestedDestinations(root, defaultRegistry),
    idPrefixes: config.ok ? readIdPrefixes(config.config as Record<string, unknown>) : { ...DEFAULT_ID_PREFIXES },
    items,
    issues: check.issues.map((issue) => ({ ...issue, message: presentIssueMessage(issue.message, lang) })),
    findings: folio.findings.map((finding) => presentFolioFinding(finding, lang)),
    rejected: rejectedItems(check.issues.filter((issue) => issue.code !== 'missing-context' && !knownFiles.has(issue.file)), lang),
    reviewer: readReviewer(root),
    // Only enabled destinations can make the board ask for a new export.
    exports: boardExports(root, loaded.items, items, config.ok ? config.config.product : undefined, destinations, exportedLanguage),
    summary: index.counts,
  }
}

/** Same rule as Generar: a generated file is stale when writing the confirmed items would change it. */
function boardExports(
  root: string,
  loaded: readonly LoadedItem[],
  items: readonly BoardViewItem[],
  rawProduct: string | undefined,
  destinations: Destinations,
  language: SupportedLanguage,
): ExportStaleness {
  const files = readExportFiles(root)
  const exportItems = loaded.map((entry) => itemToExport(entry.item, entry.body))
  const product = rawProduct?.trim()
  const context = { ...(product ? { product } : {}), speckit: destinations.speckit === true, agents: destinations.agents !== false, language }
  const adapters = withOrphanAdapters(
    resolveExportAdapters(defaultRegistry, exportItems, destinations, { includeProposed: false, language }),
    Object.keys(readLock(root).files),
    destinations,
    language,
  )
  const next: Record<string, string | undefined> = {}
  for (const adapter of adapters) {
    const rendered = renderExportFile(adapter, exportItems, files[adapter.id] ?? null, false, context)
    // Broken markers: Generar cannot write either, so the id comparison decides.
    if (rendered.ok) next[adapter.id] = rendered.content
  }
  const lock = readLock(root)
  const edited = Object.fromEntries(
    adapters.map((adapter) => [adapter.id, blockEdited(lock, adapter.path, files[adapter.id] ?? null)]),
  )
  return exportStaleness(items, files, {
    registry: { destinations: defaultRegistry.destinations, adapters },
    enabled: adapters.filter((adapter) => adapterEnabled(adapter, destinations) || adapter.orphan === true).map((adapter) => adapter.id),
    next,
    edited,
    context,
  })
}

function toView(root: string, entry: LoadedItem): BoardViewItem {
  const { item } = entry
  const view: BoardViewItem = {
    id: item.id,
    type: item.type,
    title: item.title,
    status: item.status,
    severity: itemSeverity(item),
    source: item.source,
    modifiedAt: statSync(entry.file).mtime.toISOString(),
    traced: inspectSourceRef(root, item.source).ok,
    body: entry.body.trim(),
    document: readDocument(entry.file),
    sourcePreview: previewSource(root, item.source),
  }
  if (item.severity === undefined) view.severityMissing = true
  if (item.scope !== undefined) view.scope = item.scope
  if (item.origin !== undefined) view.origin = item.origin
  if (item.related !== undefined) view.related = item.related
  if (item.superseded_by !== undefined) view.supersededBy = item.superseded_by
  if (item.review_note !== undefined) view.reviewNote = item.review_note

  if (item.type === 'BR') {
    view.when = item.when
    view.then = item.then
    if (item.applies_to !== undefined) view.appliesTo = item.applies_to
    if (item.flow !== undefined) view.flow = item.flow
    if (item.order !== undefined) view.order = item.order
  } else if (item.type === 'AR') {
    if (item.layer !== undefined) view.layer = item.layer
    if (item.kind !== undefined) view.kind = item.kind
    if (item.stance !== undefined) view.stance = item.stance
    if (item.decision !== undefined) view.decision = item.decision
    if (item.reason !== undefined) view.reason = item.reason
    if (item.rejected_alternative !== undefined) view.rejectedAlternative = item.rejected_alternative
  } else if (item.type === 'HR') {
    view.when = item.when
    view.command = item.command
  } else if (item.type === 'DT') {
    if (item.definition !== undefined) view.definition = item.definition
    view.fields = item.fields.map((field) => ({
      name: field.name,
      type: field.type,
      ...(field.rule !== undefined ? { rule: field.rule } : {}),
    }))
    if (item.relations !== undefined) {
      view.relations = item.relations.map((relation) => ({
        target: relation.target,
        cardinality: relation.cardinality,
      }))
    }
  }

  return view
}

function rejectedItems(issues: Issue[], lang: SupportedLanguage): RejectedItem[] {
  const byFile = new Map<string, Issue>()
  for (const issue of issues) {
    if (!byFile.has(issue.file)) byFile.set(issue.file, issue)
  }

  return [...byFile.values()].map((issue) => {
    const loose = readLoose(issue.file)
    const type = loose.type === 'BR' || loose.type === 'AR' || loose.type === 'DT' || loose.type === 'HR' ? loose.type : null
    const field = issue.message.split(': ')[0] || 'yaml'
    const value = field === 'when' ? loose.when : undefined
    return {
      id: loose.id ?? path.basename(issue.file, '.md'),
      type,
      title: loose.title ?? path.basename(issue.file),
      field,
      ...(value !== undefined ? { value } : {}),
      line: issue.line,
      message: readableIssue(field, issue.message, value, lang),
      ...(loose.command !== undefined ? { command: loose.command } : {}),
    }
  })
}

function readableIssue(field: string, message: string, value: string | undefined, lang: SupportedLanguage): string {
  if (field === 'when' && value) {
    return lang === 'en'
      ? `${value} is not a valid moment. Use commit, task (tarea) or merge.`
      : `${value} no es un momento válido. Usa commit, tarea o merge.`
  }
  return presentIssueMessage(message, lang)
}

function readLoose(file: string): { id?: string; type?: string; title?: string; when?: string; command?: string } {
  try {
    const data = matter(readFileSync(file, 'utf8')).data
    if (data === null || typeof data !== 'object') return {}
    const record = data as Record<string, unknown>
    return {
      ...(typeof record.id === 'string' ? { id: record.id } : {}),
      ...(typeof record.type === 'string' ? { type: record.type } : {}),
      ...(typeof record.title === 'string' ? { title: record.title } : {}),
      ...(typeof record.when === 'string' ? { when: record.when } : {}),
      ...(typeof record.command === 'string' ? { command: record.command } : {}),
    }
  } catch {
    return {}
  }
}

function readDocument(file: string): string {
  try {
    return readFileSync(file, 'utf8').trimEnd()
  } catch {
    return ''
  }
}

function previewSource(root: string, source: string): SourcePreview | undefined {
  const match = /^(?:sources\/)?(.+?)#L([1-9]\d*)$/.exec(source)
  if (!match) return undefined
  const file = `sources/${match[1]}`
  const focus = Number(match[2])
  let text = ''
  try {
    text = readFileSync(path.join(projectDir(root), file), 'utf8')
  } catch {
    return undefined
  }
  const rows = text.split('\n')
  const last = text.endsWith('\n') ? rows.length - 1 : rows.length
  const start = Math.max(1, focus - 2)
  const end = Math.min(last, focus + 1)
  const lines = []
  for (let number = start; number <= end; number += 1) {
    lines.push({ number, text: rows[number - 1] ?? '' })
  }
  return { file, focus, lines }
}

function configuredName(config: Record<string, unknown>, fallback: string): string {
  return typeof config.name === 'string' && config.name.trim().length > 0 ? config.name.trim() : fallback
}

function configuredLanguage(config: Record<string, unknown>): string {
  return typeof config.language === 'string' && config.language.trim().length > 0 ? config.language.trim() : DEFAULT_LANGUAGE
}

function projectName(root: string, lang: SupportedLanguage): string {
  const words = path
    .basename(root)
    .split(/[-_\s]+/)
    .filter((word) => word.length > 0)
  if (words.length === 0) return lang === 'en' ? 'Project' : 'Proyecto'
  return words.map((word) => word.charAt(0).toLocaleUpperCase('es') + word.slice(1)).join(' ')
}
