import { describe, expect, it } from 'vitest'
import { destinationRank, sortByDestination } from '../src/core/destinations'

describe('destination order', () => {
  it('puts AGENTS.md first and Spec Kit last', () => {
    expect(sortByDestination(['speckit', 'agents'], (name) => name)).toEqual(['agents', 'speckit'])
  })

  it('places any future destination between AGENTS.md and Spec Kit', () => {
    const sorted = sortByDestination(['speckit', 'odd', 'agents', 'rdd'], (name) => name)
    expect(sorted).toEqual(['agents', 'odd', 'rdd', 'speckit'])
    expect(destinationRank('odd')).toBeGreaterThan(destinationRank('agents'))
    expect(destinationRank('odd')).toBeLessThan(destinationRank('speckit'))
  })

  it('keeps the original order inside the same destination', () => {
    const docs = [
      { doc: 'constitution', destination: 'speckit' },
      { doc: 'brief', destination: 'speckit' },
      { doc: 'agents', destination: 'agents' },
    ]
    expect(sortByDestination(docs, (entry) => entry.destination).map((entry) => entry.doc)).toEqual(['agents', 'constitution', 'brief'])
  })
})
