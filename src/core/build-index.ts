import type { Item } from './item'

export type ContextIndex = {
  byId: ReadonlyMap<string, Item>
  counts: {
    byType: Record<Item['type'], number>
    byStatus: Record<Item['status'], number>
  }
  outgoing: ReadonlyMap<string, readonly string[]>
  incoming: ReadonlyMap<string, readonly string[]>
  duplicates: readonly string[]
}

export function buildIndex(items: readonly Item[]): ContextIndex {
  const byId = new Map<string, Item>()
  const seen = new Map<string, number>()
  const counts = {
    byType: { BR: 0, AR: 0, DT: 0, HR: 0 },
    byStatus: { propuesto: 0, confirmado: 0 },
  }
  const outgoing = new Map<string, string[]>()
  const incoming = new Map<string, string[]>()

  for (const item of items) {
    seen.set(item.id, (seen.get(item.id) ?? 0) + 1)
    if (!byId.has(item.id)) byId.set(item.id, item)
    counts.byType[item.type] += 1
    counts.byStatus[item.status] += 1

    const refs = citedIds(item)
    outgoing.set(item.id, [...(outgoing.get(item.id) ?? []), ...refs])
    for (const ref of refs) {
      incoming.set(ref, [...(incoming.get(ref) ?? []), item.id])
    }
  }

  const duplicates = [...seen.entries()].filter(([, count]) => count > 1).map(([id]) => id)
  return { byId, counts, outgoing, incoming, duplicates }
}

function citedIds(item: Item): string[] {
  const related = item.related ?? []
  const targets = item.type === 'DT' ? (item.relations ?? []).map((relation) => relation.target) : []
  return [...related, ...targets]
}
