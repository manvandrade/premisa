import { describe, expect, it } from 'vitest'
import { configuredDestinations, destinationRank, enabledExportDocs, sortByDestination } from '../src/core/destinations'
import { EXPORT_DOCS, EXPORT_DOC_DESTINATION } from '../src/core/render-export'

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

  it('lists the export documents in destination order', () => {
    expect([...EXPORT_DOCS]).toEqual(sortByDestination(EXPORT_DOCS, (doc) => EXPORT_DOC_DESTINATION[doc]))
    expect(EXPORT_DOCS[0]).toBe('agents')
  })
})

describe('enabled destinations', () => {
  it('reads destinations from config, on unless set to false', () => {
    expect(configuredDestinations({})).toEqual({ agents: true, speckit: true })
    expect(configuredDestinations({ destinations: { speckit: false } })).toEqual({ agents: true, speckit: false })
    expect(configuredDestinations({ destinations: 'nope' })).toEqual({ agents: true, speckit: true })
  })

  it('lists only the documents of enabled destinations, in destination order', () => {
    expect(enabledExportDocs({ agents: true, speckit: true })).toEqual(['agents', 'constitution', 'brief'])
    expect(enabledExportDocs({ agents: true, speckit: false })).toEqual(['agents'])
    expect(enabledExportDocs({ agents: false, speckit: true })).toEqual(['constitution', 'brief'])
    expect(enabledExportDocs({ agents: false, speckit: false })).toEqual([])
  })
})
