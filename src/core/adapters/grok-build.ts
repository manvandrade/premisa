import type { Destinations, ExportAdapter, ExportDestination } from '../export-registry'
import { t, type SupportedLanguage } from '../i18n'
import type { ExportItem } from '../render-export'
import { globAdapters, pathAdapterBase } from './path-rules'

export const grokBuildDestination: ExportDestination = {
  id: 'grok-build',
  label: 'Grok Build',
  detail: '.cursor/rules/*.mdc',
  defaultEnabled: false,
  detect: ['.cursor', '.cursor/rules'],
}

function languageOf(language: SupportedLanguage | undefined): SupportedLanguage {
  return language ?? 'es'
}

export function grokBuildAdapters(
  items: readonly ExportItem[],
  destinations: Destinations,
  includeProposed: boolean,
  language?: SupportedLanguage,
): ExportAdapter[] {
  const lang = languageOf(language)
  const adapters: ExportAdapter[] = []
  if (destinations.agents === false) {
    adapters.push(
      pathAdapterBase({
        id: 'grok-build',
        destination: 'grok-build',
        path: '.cursor/rules/premisa.mdc',
        title: t(lang, 'export.grok.generalTitle'),
        detail: t(lang, 'export.grok.generalDetail'),
        tab: 'premisa.mdc',
        help: t(lang, 'export.grok.generalHelp'),
        general: true,
        ownsFile: true,
        frontmatter: '---\nalwaysApply: true\n---\n',
      }),
    )
  }
  adapters.push(
    ...globAdapters(items, includeProposed, lang, (glob, slug, current) =>
      pathAdapterBase({
        id: `grok-build-${slug}`,
        destination: 'grok-build',
        path: `.cursor/rules/premisa-${slug}.mdc`,
        title: `.cursor/rules/premisa-${slug}.mdc`,
        detail: glob,
        tab: `premisa-${slug}.mdc`,
        help: t(current, 'export.grok.pathHelp', { glob }),
        glob,
        ownsFile: true,
        frontmatter: `---\ndescription: ${JSON.stringify(t(current, 'export.grok.pathDescription', { glob }))}\nglobs: ${glob}\nalwaysApply: false\n---\n`,
      }),
    ),
  )
  return adapters
}
