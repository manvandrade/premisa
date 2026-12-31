import type { Scope } from './severity'
import { itemsForExport, type ExportItem } from './render-export'

/** Globs listed on the item. `global` and a missing scope are not path rules. */
export function itemGlobs(item: { scope?: Scope }): string[] {
  return Array.isArray(item.scope) ? item.scope : []
}

/** True when the item belongs in the general rule: no scope, or `global`. */
export function isGlobalScope(item: { scope?: Scope }): boolean {
  return item.scope === undefined || item.scope === 'global'
}

/** Unique globs of items that will be exported, sorted for stable files. */
export function exportGlobs(items: readonly ExportItem[], includeProposed: boolean): string[] {
  const globs = new Set<string>()
  for (const item of itemsForExport(items, includeProposed)) {
    for (const glob of itemGlobs(item)) globs.add(glob)
  }
  return [...globs].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
}

/** Globs of every non-superseded item, so Generate can list files before including proposed ones. */
export function knownGlobs(items: readonly ExportItem[]): string[] {
  return exportGlobs(items, true)
}
