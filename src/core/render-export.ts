import type { ExportAdapter } from './export-registry'
import {
  kindLabel,
  QUALITY_WHENS,
  severityLabelFor,
  stanceLabel,
  t,
  whenLabel,
  type ArchitectureKind,
  type ArchitectureStance,
  type QualityWhen,
  type SupportedLanguage,
} from './i18n'
import type { Item } from './item'
import { itemSeverity, type Scope, type Severity } from './severity'
import { END_MARKER, START_MARKER, mergePremisaBlock, type MergeBlockResult } from './premisa-block'

export type ExportItem = {
  id: string
  type: 'BR' | 'AR' | 'DT' | 'HR'
  status: 'propuesto' | 'confirmado'
  /** Resolved: a missing severity reads as should. */
  severity: Severity
  title: string
  source: string
  body: string
  when?: string
  then?: string
  appliesTo?: string[]
  flow?: string
  order?: number
  related?: string[]
  layer?: string
  kind?: 'capa' | 'patron'
  stance?: 'usar' | 'evitar'
  command?: string
  fields?: { name: string; type: string; rule?: string }[]
  relations?: { target: string; cardinality: string }[]
  /** AR key decision: only the brief writes it (Decisiones clave). */
  decision?: string
  reason?: string
  rejectedAlternative?: string
  /** DT glossary entry: only the brief writes it (Glosario). */
  definition?: string
  /** When set, the item stays on disk and is left out of every export. */
  supersededBy?: string
  /** Copied from the item so path destinations can resolve one file per glob. */
  scope?: Scope
}

/** Project data an adapter may need besides the items (from config.yml and destinations). */
export type ExportContext = {
  product?: string
  /**
   * Whether Spec Kit is on. Missing reads as off, matching config defaults.
   * When on, AGENTS.md points at the constitution and the brief. When off, it links to the brief only if BR/AR/DT items will be exported.
   */
  speckit?: boolean
  /**
   * Whether AGENTS.md is on. Missing reads as on. When off, Grok Build and Copilot
   * write a general rule for global items.
   */
  agents?: boolean
  /** Language of generated labels. Missing keeps the historical Spanish export. */
  language?: SupportedLanguage
}

/** Export labels stay Spanish unless the context asks for another language. */
export function exportContextLanguage(context: ExportContext = {}): SupportedLanguage {
  return context.language ?? 'es'
}

/** Spec Kit is on only when the export context says so. A missing key counts as off. */
export function specKitOn(context: ExportContext = {}): boolean {
  return context.speckit === true
}

/** A titled section of a generated file holding every exported item of one type. */
export type ExportSection = { title: string; type: ExportItem['type'] }

export function itemsForExport(items: readonly ExportItem[], includeProposed: boolean): ExportItem[] {
  return items
    .filter((item) => !item.supersededBy && (item.status === 'confirmado' || (includeProposed && item.status === 'propuesto')))
    .slice()
    .sort((left, right) => compareIds(left.id, right.id))
}

export function exportItemCount(adapter: ExportAdapter, items: readonly ExportItem[], context: ExportContext = {}): number {
  return items.filter((item) => adapter.includes(item, context)).length
}

export function itemToExport(item: Item, body = ''): ExportItem {
  const common = {
    id: item.id,
    status: item.status,
    severity: itemSeverity(item),
    title: item.title,
    source: item.source,
    body: body.replace(/\r\n/g, '\n').trim(),
    ...(item.related !== undefined ? { related: item.related } : {}),
    ...(item.superseded_by !== undefined ? { supersededBy: item.superseded_by } : {}),
    ...(item.scope !== undefined ? { scope: item.scope } : {}),
  }
  if (item.type === 'BR') {
    return {
      ...common,
      type: 'BR',
      when: item.when,
      then: item.then,
      ...(item.applies_to !== undefined ? { appliesTo: item.applies_to } : {}),
      ...(item.flow !== undefined ? { flow: item.flow } : {}),
      ...(item.order !== undefined ? { order: item.order } : {}),
    }
  }
  if (item.type === 'AR') {
    return {
      ...common,
      type: 'AR',
      ...(item.layer !== undefined ? { layer: item.layer } : {}),
      ...(item.kind !== undefined ? { kind: item.kind } : {}),
      ...(item.stance !== undefined ? { stance: item.stance } : {}),
      ...(item.decision !== undefined ? { decision: item.decision } : {}),
      ...(item.reason !== undefined ? { reason: item.reason } : {}),
      ...(item.rejected_alternative !== undefined ? { rejectedAlternative: item.rejected_alternative } : {}),
    }
  }
  if (item.type === 'HR') {
    return { ...common, type: 'HR', command: item.command, when: item.when }
  }
  return {
    ...common,
    type: 'DT',
    ...(item.definition !== undefined ? { definition: item.definition } : {}),
    fields: item.fields.map((field) => ({
      name: field.name,
      type: field.type,
      ...(field.rule !== undefined ? { rule: field.rule } : {}),
    })),
    ...(item.relations !== undefined
      ? { relations: item.relations.map((relation) => ({ target: relation.target, cardinality: relation.cardinality })) }
      : {}),
  }
}

export function renderItem(item: ExportItem, language: SupportedLanguage = 'es'): string[] {
  const lines = [`### ${item.id} ${item.title}`, `- ${t(language, 'export.field.severity')}: ${severityLabelFor(item.severity, language)}`]
  if (item.type === 'BR') {
    if (item.when) lines.push(`- ${t(language, 'export.field.if')}: ${item.when}`)
    if (item.then) lines.push(`- ${t(language, 'export.field.then')}: ${item.then}`)
    if (item.appliesTo && item.appliesTo.length > 0) lines.push(`- ${t(language, 'export.field.appliesTo')}: ${item.appliesTo.join(', ')}`)
    if (item.flow) lines.push(`- ${t(language, 'export.field.flow')}: ${item.flow}`)
    if (item.order !== undefined) lines.push(`- ${t(language, 'export.field.order')}: ${item.order}`)
  } else if (item.type === 'AR') {
    if (item.layer) lines.push(`- ${t(language, 'export.field.layer')}: ${item.layer}`)
    if (item.kind) lines.push(`- kind: ${kindLabel(language, item.kind as ArchitectureKind)}`)
    if (item.stance) lines.push(`- stance: ${stanceLabel(language, item.stance as ArchitectureStance)}`)
  } else if (item.type === 'DT') {
    if (item.fields && item.fields.length > 0) {
      lines.push(`- ${t(language, 'export.field.fields')}:`)
      for (const field of item.fields) {
        const rule = field.rule ? ` — ${field.rule}` : ''
        lines.push(`  - ${field.name}: ${field.type}${rule}`)
      }
    }
    if (item.relations && item.relations.length > 0) {
      lines.push(`- ${t(language, 'export.field.relations')}: ${item.relations.map((relation) => `${relation.target} (${relation.cardinality})`).join(', ')}`)
    }
  } else {
    if (item.command) lines.push(`- ${t(language, 'export.field.command')}: \`${item.command}\``)
    if (item.when) lines.push(`- ${t(language, 'export.field.when')}: ${exportWhen(item.when, language)}`)
  }
  if (item.related && item.related.length > 0) lines.push(`- ${t(language, 'export.field.related')}: ${item.related.join(', ')}`)
  if (item.source) lines.push(`- ${t(language, 'export.field.source')}: ${item.source}`)
  const body = item.body.replace(/\r\n/g, '\n').trim()
  if (body.length > 0) {
    lines.push('')
    lines.push(...body.split('\n'))
  }
  return lines
}

/**
 * Shared block layout: one `## title` section per type, items sorted by id.
 * `items` must already be the adapter's own items. `lead` is a note right after
 * the start marker; `head` and `tail` are content before and after the type
 * sections. Only content (sections, head, tail) replaces the empty message.
 */
export function renderSectionsBlock(
  sectionList: readonly ExportSection[],
  items: readonly ExportItem[],
  includeProposed: boolean,
  extra: { lead?: readonly string[]; head?: readonly string[]; tail?: readonly string[]; language?: SupportedLanguage } = {},
): string {
  const language = extra.language ?? 'es'
  const selected = itemsForExport(items, includeProposed)
  const lines = [START_MARKER, '']
  if (extra.lead && extra.lead.length > 0) lines.push(...extra.lead, '')
  const head = extra.head ?? []
  const tail = extra.tail ?? []
  if (head.length > 0) lines.push(...head)
  const sections = sectionList
    .map((section) => ({
      title: section.title,
      blocks: selected
        .filter((item) => item.type === section.type)
        .slice()
        .sort(compareExportItems)
        .map((item) => renderItem(item, language)),
    }))
    .filter((section) => section.blocks.length > 0)

  if (sections.length === 0 && head.length === 0 && tail.length === 0) {
    lines.push(includeProposed ? t(language, 'export.empty.any') : t(language, 'export.empty.confirmed'))
  } else {
    sections.forEach((section, index) => {
      if (index > 0 || head.length > 0) lines.push('')
      lines.push(`## ${section.title}`, '')
      section.blocks.forEach((block, itemIndex) => {
        if (itemIndex > 0) lines.push('')
        lines.push(...block)
      })
    })
  }
  if (tail.length > 0) {
    if (sections.length > 0 || head.length > 0) lines.push('')
    lines.push(...tail)
  }

  lines.push('', END_MARKER)
  return `${lines.join('\n')}\n`
}

const HEADER = /^<!-- ítems: (.+) -->$/
const NO_IDS = new Set(['ninguno', 'none'])

/** Ids a file includes: the adapter's own list, or the exported items it holds. Sorted, without repeats. */
export function includedIds(adapter: ExportAdapter, items: readonly ExportItem[], includeProposed: boolean, context: ExportContext = {}): string[] {
  const ids = adapter.includedIds
    ? adapter.includedIds(items, includeProposed, context)
    : itemsForExport(items.filter((item) => adapter.includes(item, context)), includeProposed).map((item) => item.id)
  return [...new Set(ids)].sort(compareIds)
}

/**
 * The adapter's block with the traceability header right after the start marker:
 * `<!-- ítems: AR-001, BR-002 -->`. Every adapter gets it; none has to write it.
 */
export function renderExportBlock(
  adapter: ExportAdapter,
  items: readonly ExportItem[],
  includeProposed: boolean,
  context: ExportContext = {},
): string {
  const block = adapter.renderBlock(items, includeProposed, context)
  const ids = includedIds(adapter, items, includeProposed, context)
  const empty = t(exportContextLanguage(context), 'export.header.none')
  const header = `<!-- ítems: ${ids.length > 0 ? ids.join(', ') : empty} -->`
  const start = `${START_MARKER}\n`
  return block.startsWith(start) ? `${start}${header}\n${block.slice(start.length)}` : block
}

/** Ids listed in the header inside the premisa block; [] when there is none. */
export function headerIds(content: string): string[] {
  let inside = false
  for (const raw of content.split('\n')) {
    const line = raw.replace(/\r$/, '').trim()
    if (line === START_MARKER) inside = true
    else if (line === END_MARKER) return []
    else if (inside) {
      const match = HEADER.exec(line)
      if (!match) return []
      return NO_IDS.has(match[1]!) ? [] : match[1]!.split(',').map((id) => id.trim())
    }
  }
  return []
}

/** The adapter's block merged into the file between premisa markers; text outside them is kept. */
export function renderExportFile(
  adapter: ExportAdapter,
  items: readonly ExportItem[],
  existing: string | null,
  includeProposed: boolean,
  context: ExportContext = {},
): MergeBlockResult {
  if (keepsUserFile(adapter, existing)) return { ok: true, content: existing! }
  if (adapter.orphan) return { ok: true, content: existing ?? '' }
  const block = renderExportBlock(adapter, items, includeProposed, context)
  if (adapter.ownsFile) {
    const language = exportContextLanguage(context)
    const frontmatter = adapter.frontmatter?.replace(/\r\n/g, '\n').replace(/\n*$/, '\n') ?? ''
    const header = t(language, 'export.generated.header')
    return { ok: true, content: `${frontmatter}\n${header}\n\n${block}` }
  }
  const merged = mergePremisaBlock(existing, block)
  if (!merged.ok) return merged
  const fileTitle = exportedFileTitle(adapter, exportContextLanguage(context))
  if ((existing === null || existing.length === 0) && fileTitle) {
    return { ok: true, content: `# ${fileTitle}\n\n${merged.content}` }
  }
  return merged
}

/** True when the adapter leaves this file alone: it exists, it is the user's and it has no premisa markers. */
export function keepsUserFile(adapter: ExportAdapter, existing: string | null): boolean {
  if (!adapter.keepUserFile || existing === null || existing.length === 0) return false
  return !existing.includes(START_MARKER) && !existing.includes(END_MARKER)
}

export function markerInText(text: string | undefined): boolean {
  return text !== undefined && (text.includes(START_MARKER) || text.includes(END_MARKER))
}

export function markerInExportItem(item: ExportItem): boolean {
  const text = [
    item.title,
    item.body,
    item.source,
    item.then,
    item.when,
    item.command,
    item.layer,
    item.kind,
    item.stance,
    item.flow,
    item.decision,
    item.reason,
    item.rejectedAlternative,
    item.definition,
    ...(item.appliesTo ?? []),
    ...(item.related ?? []),
    ...(item.fields ?? []).flatMap((field) => [field.name, field.type, field.rule ?? '']),
    ...(item.relations ?? []).map((relation) => relation.target),
  ].join('\n')
  return text.includes(START_MARKER) || text.includes(END_MARKER)
}

function exportedFileTitle(adapter: ExportAdapter, language: SupportedLanguage): string | undefined {
  if (adapter.id === 'agents') return t(language, 'export.agents.fileTitle')
  return adapter.fileTitle
}

function exportWhen(when: string, language: SupportedLanguage): string {
  return (QUALITY_WHENS as readonly string[]).includes(when) ? whenLabel(language, when as QualityWhen) : when
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

/** Required items first, then recommended; ids break ties so the file stays stable. */
function compareExportItems(left: ExportItem, right: ExportItem): number {
  if (left.severity !== right.severity) return left.severity === 'must' ? -1 : 1
  return compareIds(left.id, right.id)
}
