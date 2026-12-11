type ReviewCandidate = { id: string; source: string; status: 'propuesto' | 'confirmado' }

/**
 * Pending items whose `source` points at the same file and line. Deterministic:
 * two proposals from one line may be one rule split in two.
 * Returns, for each pending id, the other pending ids on its line.
 */
export function sameLineGroups(items: readonly ReviewCandidate[]): Record<string, string[]> {
  const bySource = new Map<string, string[]>()
  for (const item of items) {
    if (item.status !== 'propuesto') continue
    const ids = bySource.get(item.source) ?? []
    ids.push(item.id)
    bySource.set(item.source, ids)
  }
  const groups: Record<string, string[]> = {}
  for (const ids of bySource.values()) {
    if (ids.length < 2) continue
    const sorted = [...ids].sort()
    for (const id of sorted) groups[id] = sorted.filter((other) => other !== id)
  }
  return groups
}
