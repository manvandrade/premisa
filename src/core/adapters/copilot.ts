import type { Destinations, ExportAdapter, ExportDestination } from '../export-registry'
import { t, type SupportedLanguage } from '../i18n'
import type { ExportItem } from '../render-export'
import { globAdapters, pathAdapterBase } from './path-rules'

export const COPILOT_INSTRUCTIONS_PATH = '.github/copilot-instructions.md'

export const copilotDestination: ExportDestination = {
  id: 'copilot',
  label: 'GitHub Copilot',
  detail: '.github/copilot-instructions.md',
  defaultEnabled: false,
  detect: ['.github/copilot-instructions.md', '.github/instructions'],
}

function languageOf(language: SupportedLanguage | undefined): SupportedLanguage {
  return language ?? 'es'
}

export function copilotAdapters(
  items: readonly ExportItem[],
  destinations: Destinations,
  includeProposed: boolean,
  language?: SupportedLanguage,
): ExportAdapter[] {
  const lang = languageOf(language)
  const adapters: ExportAdapter[] = []
  if (destinations.agents === false) {
    adapters.push({
      ...pathAdapterBase({
        id: 'copilot',
        destination: 'copilot',
        path: COPILOT_INSTRUCTIONS_PATH,
        title: t(lang, 'export.copilot.generalTitle'),
        detail: t(lang, 'export.copilot.generalDetail'),
        tab: 'copilot-instructions.md',
        help: t(lang, 'export.copilot.generalHelp'),
        general: true,
        ownsFile: false,
        frontmatter: '',
      }),
      fileTitle: t(lang, 'export.copilot.fileTitle'),
    })
  }
  adapters.push(
    ...globAdapters(items, includeProposed, lang, (glob, slug, current) =>
      pathAdapterBase({
        id: `copilot-${slug}`,
        destination: 'copilot',
        path: `.github/instructions/premisa-${slug}.instructions.md`,
        title: `.github/instructions/premisa-${slug}.instructions.md`,
        detail: glob,
        tab: `premisa-${slug}.instructions.md`,
        help: t(current, 'export.copilot.pathHelp', { glob }),
        glob,
        ownsFile: true,
        frontmatter: `---\napplyTo: ${JSON.stringify(glob)}\n---\n`,
      }),
    ),
  )
  return adapters
}
