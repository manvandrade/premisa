/**
 * Display and write order for export destinations, everywhere in premisa:
 * AGENTS.md always comes first, Spec Kit always last, and any other destination
 * (current or future) sits between them in the order it was listed.
 */
export const FIRST_DESTINATION = 'agents'
export const LAST_DESTINATION = 'speckit'

export function destinationRank(name: string): number {
  if (name === FIRST_DESTINATION) return 0
  if (name === LAST_DESTINATION) return 2
  return 1
}

/** Stable sort by destination rank; entries of the same rank keep their order. */
export function sortByDestination<T>(items: readonly T[], destinationOf: (item: T) => string): T[] {
  return items
    .map((item, index) => ({ item, index, rank: destinationRank(destinationOf(item)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item)
}
