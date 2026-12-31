import { END_MARKER, START_MARKER } from './premisa-block'
import { defaultRegistry } from './adapters'
import type { ExportRegistry } from './export-registry'
import type { ExportContext } from './render-export'
import type { Scope, Severity } from './severity'

type StalenessItem = {
  id: string
  type: 'BR' | 'AR' | 'DT' | 'HR'
  status: 'propuesto' | 'confirmado'
  severity?: Severity
  supersededBy?: string
  scope?: Scope
}

export type LeavingReason = 'proposed' | 'moved' | 'removed' | 'superseded'

export type DocStaleness = {
  generated: boolean
  stale: boolean
  /** Ids cited in the file today. */
  cited: string[]
  entering: string[]
  /** proposed: back in review; moved: still confirmed but now belongs to another file (severity); removed: gone. */
  leaving: { id: string; reason: LeavingReason }[]
  /** The block changed by hand since premisa wrote it (hash differs from premisa.lock). */
  edited: boolean
  /** Leftover owned file whose glob is no longer exported. */
  orphan?: boolean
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

export type ExportFileState = 'new' | 'stale' | 'current'

/** new: the file does not exist yet; stale: writing would change it; current: writing changes nothing. */
export function exportFileState(current: string | null | undefined, next: string): ExportFileState {
  if (current === null || current === undefined || current.length === 0) return 'new'
  return current === next ? 'current' : 'stale'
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
    /**
     * Full content each file would have after writing. When given, a generated file is
     * also stale if writing would change it (format, product, glossary…), not only its ids.
     */
    next?: Record<string, string | undefined>
    /** Adapter ids whose block was edited by hand (from the lock); computed by the caller, which can hash. */
    edited?: Record<string, boolean>
    /** Destinations and product, so the brief expects must items when Spec Kit is off. */
    context?: ExportContext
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
      byDoc[doc] = { generated: false, stale: adapter.orphan === true, cited: [], entering: [], leaving: [], edited: false, ...(adapter.orphan ? { orphan: true } : {}) }
      continue
    }
    if (adapter.orphan) {
      byDoc[doc] = { generated: true, stale: true, cited: citedIds(content), entering: [], leaving: [], edited: options.edited?.[doc] === true, orphan: true }
      continue
    }
    const cited = citedIds(content)
    const expected = items
      .filter((item) => item.status === 'confirmado' && !item.supersededBy && adapter.includes(item, options.context))
      .map((item) => item.id)
    const entering = expected.filter((id) => !cited.includes(id)).sort()
    const leaving = cited
      .filter((id) => !expected.includes(id))
      .sort()
      .map((id) => ({ id, reason: leavingReason(byId.get(id)) }))
    const nextContent = options.next?.[doc]
    const changed = nextContent !== undefined && exportFileState(content, nextContent) === 'stale'
    byDoc[doc] = {
      generated: true,
      stale: changed || entering.length > 0 || leaving.length > 0,
      cited,
      entering,
      leaving,
      edited: options.edited?.[doc] === true,
    }
  }
  return { stale: enabled.some((doc) => byDoc[doc]?.stale === true), byDoc }
}

function leavingReason(item: StalenessItem | undefined): LeavingReason {
  if (item === undefined) return 'removed'
  if (item.supersededBy) return 'superseded'
  return item.status === 'propuesto' ? 'proposed' : 'moved'
}
