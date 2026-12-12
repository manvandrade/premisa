import { END_MARKER, START_MARKER } from './premisa-block'
import { defaultRegistry } from './adapters'
import type { ExportRegistry } from './export-registry'

type StalenessItem = { id: string; type: 'BR' | 'AR' | 'DT' | 'HR'; status: 'propuesto' | 'confirmado' }

export type DocStaleness = {
  generated: boolean
  stale: boolean
  /** Ids cited in the file today. */
  cited: string[]
  entering: string[]
  leaving: { id: string; reason: 'proposed' | 'removed' }[]
}

/** byDoc is keyed by adapter id. */
export type ExportStaleness = { stale: boolean; byDoc: Record<string, DocStaleness> }

const HEADING = /^###\s+([A-Z]{2,4}-\d{3})\b/

/** Item ids cited as `### ID title` headings inside the premisa block. */
export function citedIds(content: string): string[] {
  const ids: string[] = []
  let inside = false
  for (const raw of content.split('\n')) {
    const line = raw.replace(/\r$/, '').trim()
    if (line === START_MARKER) inside = true
    else if (line === END_MARKER) inside = false
    else if (inside) {
      const match = HEADING.exec(line)
      if (match?.[1] && !ids.includes(match[1])) ids.push(match[1])
    }
  }
  return ids
}

/**
 * A generated file is stale when the confirmed ids for its destination differ
 * from the ids it cites. Reads the files only; no state is stored.
 */
export function exportStaleness(
  items: readonly StalenessItem[],
  files: Record<string, string | null>,
  options: {
    registry?: ExportRegistry
    /** Adapter ids that count towards `stale` (enabled destinations). Defaults to all. */
    enabled?: readonly string[]
  } = {},
): ExportStaleness {
  const registry = options.registry ?? defaultRegistry
  const enabled = options.enabled ?? registry.adapters.map((adapter) => adapter.id)
  const byId = new Map(items.map((item) => [item.id, item]))
  const byDoc: Record<string, DocStaleness> = {}
  for (const adapter of registry.adapters) {
    const doc = adapter.id
    const content = files[doc]
    if (content === null || content === undefined) {
      byDoc[doc] = { generated: false, stale: false, cited: [], entering: [], leaving: [] }
      continue
    }
    const cited = citedIds(content)
    const expected = items.filter((item) => item.status === 'confirmado' && adapter.types.includes(item.type)).map((item) => item.id)
    const entering = expected.filter((id) => !cited.includes(id)).sort()
    const leaving = cited
      .filter((id) => !expected.includes(id))
      .sort()
      .map((id) => ({ id, reason: byId.get(id)?.status === 'propuesto' ? ('proposed' as const) : ('removed' as const) }))
    byDoc[doc] = { generated: true, stale: entering.length > 0 || leaving.length > 0, cited, entering, leaving }
  }
  return { stale: enabled.some((doc) => byDoc[doc]?.stale === true), byDoc }
}
