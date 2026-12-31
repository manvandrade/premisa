import { copilotAdapters } from './adapters/copilot'
import { grokBuildAdapters } from './adapters/grok-build'
import { orphanAdapter } from './adapters/path-rules'
import { sortByDestination } from './destinations'
import type { Destinations, ExportAdapter, ExportRegistry } from './export-registry'
import { hashesWholeFile } from './export-paths'
import type { ExportContext, ExportItem } from './render-export'
import type { SupportedLanguage } from './i18n'

/**
 * Concrete files for the current items and destination switches. Static adapters stay
 * as they are; Grok Build and Copilot add one file per glob, plus a general file when
 * AGENTS.md is off.
 */
export function resolveExportAdapters(
  registry: ExportRegistry,
  items: readonly ExportItem[],
  destinations: Destinations,
  options: { includeProposed?: boolean; language?: ExportContext['language'] } = {},
): ExportAdapter[] {
  const resolved = [...registry.adapters]
  const includeProposed = options.includeProposed !== false
  if (destinations['grok-build'] === true) {
    resolved.push(...grokBuildAdapters(items, destinations, includeProposed, options.language))
  }
  if (destinations.copilot === true) {
    resolved.push(...copilotAdapters(items, destinations, includeProposed, options.language))
  }
  return sortByDestination(resolved, (adapter) => adapter.destination)
}

/** Adapter id for a leftover owned file, from its path. */
export function orphanAdapterId(relativePath: string): string | undefined {
  const grok = /^\.cursor\/rules\/premisa(?:-(.+))?\.mdc$/.exec(relativePath)
  if (grok) return grok[1] ? `grok-build-${grok[1]}` : 'grok-build'
  if (relativePath === '.github/copilot-instructions.md') return 'copilot'
  const copilot = /^\.github\/instructions\/premisa-(.+)\.instructions\.md$/.exec(relativePath)
  if (copilot?.[1]) return `copilot-${copilot[1]}`
  return undefined
}

/**
 * Leftover owned files still in the lock after their glob (or the general rule) is gone.
 * Generate lists them; writing does not delete them.
 */
export function withOrphanAdapters(
  adapters: readonly ExportAdapter[],
  lockPaths: readonly string[],
  destinations: Destinations,
  language: SupportedLanguage = 'es',
): ExportAdapter[] {
  const current = new Set(adapters.map((adapter) => adapter.path))
  const extras: ExportAdapter[] = []
  for (const relative of lockPaths) {
    if (current.has(relative) || !hashesWholeFile(relative)) continue
    const id = orphanAdapterId(relative)
    if (!id) continue
    const destination = id === 'copilot' || id.startsWith('copilot-') ? 'copilot' : 'grok-build'
    if (destinations[destination] !== true) continue
    extras.push(orphanAdapter({ id, destination, path: relative, language }))
  }
  return extras.length === 0 ? [...adapters] : sortByDestination([...adapters, ...extras], (adapter) => adapter.destination)
}

export function findResolvedAdapter(adapters: readonly ExportAdapter[], id: string): ExportAdapter | undefined {
  return adapters.find((adapter) => adapter.id === id)
}

/** Destination ids that expand to every current file of that destination. */
export const DESTINATION_EXPORTS = new Set(['grok-build', 'copilot'])

export function expandExportIds(
  ids: readonly string[],
  adapters: readonly ExportAdapter[],
): { ok: true; ids: string[] } | { ok: false; unknown: string } {
  const expanded: string[] = []
  for (const id of ids) {
    if (DESTINATION_EXPORTS.has(id)) {
      const owned = adapters.filter((adapter) => adapter.destination === id && adapter.orphan !== true)
      for (const adapter of owned) {
        if (!expanded.includes(adapter.id)) expanded.push(adapter.id)
      }
      continue
    }
    if (!adapters.some((adapter) => adapter.id === id)) return { ok: false, unknown: id }
    if (!expanded.includes(id)) expanded.push(id)
  }
  return { ok: true, ids: expanded }
}
