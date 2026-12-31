import type { ExportAdapter } from '../export-registry'
import { END_MARKER, START_MARKER } from '../premisa-block'
import { severityLabelFor, t, type SupportedLanguage } from '../i18n'
import { globFileSlug } from '../path-slug'
import { exportGlobs, isGlobalScope, itemGlobs } from '../path-scope'
import {
  exportContextLanguage,
  itemsForExport,
  renderItem,
  renderSectionsBlock,
  type ExportContext,
  type ExportItem,
  type ExportSection,
} from '../render-export'

export function agentsOn(context: ExportContext = {}): boolean {
  return context.agents !== false
}

export function pathSections(language: SupportedLanguage): ExportSection[] {
  return [
    { title: t(language, 'export.section.BR'), type: 'BR' },
    { title: t(language, 'export.section.AR'), type: 'AR' },
    { title: t(language, 'export.section.DT'), type: 'DT' },
    { title: t(language, 'export.section.HR'), type: 'HR' },
  ]
}

export function generatedHeader(language: SupportedLanguage): string {
  return t(language, 'export.generated.header')
}

export function renderOwnedFile(adapter: ExportAdapter, block: string, language: SupportedLanguage): string {
  const frontmatter = adapter.frontmatter?.replace(/\r\n/g, '\n').replace(/\n*$/, '\n') ?? ''
  return `${frontmatter}\n${generatedHeader(language)}\n\n${block}`
}

/** General rule: global or unscoped items, must then should, ids breaking ties. */
export function renderGeneralBlock(items: readonly ExportItem[], includeProposed: boolean, language: SupportedLanguage): string {
  const selected = itemsForExport(items.filter(isGlobalScope), includeProposed)
  const lines = [START_MARKER, '']
  const groups = (['must', 'should'] as const)
    .map((severity) => ({
      title: severityLabelFor(severity, language),
      items: selected.filter((item) => item.severity === severity).slice().sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0)),
    }))
    .filter((group) => group.items.length > 0)

  if (groups.length === 0) {
    lines.push(includeProposed ? t(language, 'export.empty.any') : t(language, 'export.empty.confirmed'))
  } else {
    groups.forEach((group, index) => {
      if (index > 0) lines.push('')
      lines.push(`## ${group.title}`, '')
      group.items.forEach((item, itemIndex) => {
        if (itemIndex > 0) lines.push('')
        lines.push(...renderItem(item, language))
      })
    })
  }
  lines.push('', END_MARKER)
  return `${lines.join('\n')}\n`
}

export function pathAdapterBase(input: {
  id: string
  destination: string
  path: string
  title: string
  detail: string
  tab: string
  help: string
  glob?: string
  general?: boolean
  frontmatter: string
  ownsFile: boolean
}): ExportAdapter {
  const adapter: ExportAdapter = {
    id: input.id,
    destination: input.destination,
    path: input.path,
    title: input.title,
    detail: input.detail,
    tab: input.tab,
    help: input.help,
    ownsFile: input.ownsFile,
    frontmatter: input.ownsFile ? input.frontmatter : undefined,
    includes: (item, context) => {
      if (input.glob) return itemGlobs(item).includes(input.glob)
      if (input.general) return !agentsOn(context) && isGlobalScope(item)
      return false
    },
    renderBlock: (items, includeProposed, context) => {
      const language = exportContextLanguage(context)
      const selected = items.filter((item) => adapter.includes(item, context))
      if (input.general) return renderGeneralBlock(selected, includeProposed, language)
      return renderSectionsBlock(pathSections(language), selected, includeProposed, { language })
    },
  }
  return adapter
}

export function globAdapters(
  items: readonly ExportItem[],
  includeProposed: boolean,
  language: SupportedLanguage | undefined,
  build: (glob: string, slug: string, language: SupportedLanguage) => ExportAdapter,
): ExportAdapter[] {
  const lang = language ?? 'es'
  const globs = exportGlobs(items, includeProposed)
  return globs.map((glob) => build(glob, globFileSlug(glob, globs), lang))
}

export function orphanAdapter(input: { id: string; destination: string; path: string; language: SupportedLanguage }): ExportAdapter {
  return {
    id: input.id,
    destination: input.destination,
    path: input.path,
    title: input.path,
    detail: t(input.language, 'export.orphan.detail'),
    tab: input.path.split('/').at(-1) ?? input.path,
    help: t(input.language, 'export.orphan.help'),
    ownsFile: true,
    orphan: true,
    includes: () => false,
    renderBlock: () => `${START_MARKER}\n\n${END_MARKER}\n`,
  }
}
