type ReviewCandidate = { id: string; source: string; status: 'propuesto' | 'confirmado' }

type OverlapCandidate = {
  id: string
  type: string
  status: 'propuesto' | 'confirmado'
  related?: readonly string[]
  appliesTo?: readonly string[]
  flow?: string
}

type OverlapRank = 0 | 1 | 2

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

/**
 * Confirmed items of the same type that overlap a proposal. Deterministic:
 * `related` in either direction, then shared `appliesTo` (BR), then the same `flow` (BR).
 * Returns, for each proposed id that has overlaps, the confirmed ids in that order.
 */
export function confirmedOverlaps(items: readonly OverlapCandidate[]): Record<string, string[]> {
  const byId = new Map(items.map((item) => [item.id, item]))
  const overlaps: Record<string, string[]> = {}

  for (const proposed of items) {
    if (proposed.status !== 'propuesto') continue
    const ranks = new Map<string, OverlapRank>()

    const consider = (id: string, rank: OverlapRank) => {
      if (id === proposed.id) return
      const other = byId.get(id)
      if (!other || other.status !== 'confirmado' || other.type !== proposed.type) return
      const current = ranks.get(id)
      if (current === undefined || rank < current) ranks.set(id, rank)
    }

    for (const id of proposed.related ?? []) consider(id, 0)
    for (const other of items) {
      if (other.status === 'confirmado' && other.type === proposed.type && (other.related ?? []).includes(proposed.id)) {
        consider(other.id, 0)
      }
    }

    if (proposed.type === 'BR') {
      const applies = new Set(proposed.appliesTo ?? [])
      for (const other of items) {
        if (other.status !== 'confirmado' || other.type !== 'BR') continue
        if ((other.appliesTo ?? []).some((value) => applies.has(value))) consider(other.id, 1)
        if (proposed.flow !== undefined && other.flow === proposed.flow) consider(other.id, 2)
      }
    }

    if (ranks.size === 0) continue
    overlaps[proposed.id] = [...ranks.entries()]
      .sort((left, right) => left[1] - right[1] || left[0].localeCompare(right[0]))
      .map(([id]) => id)
  }

  return overlaps
}
