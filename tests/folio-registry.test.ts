import { describe, expect, it } from 'vitest'
import { createFolioRegistry, defaultFolioRegistry, FOLIO_ACTIONS, findFolioAction, findFolioCheck } from '../src/core/folio'
import type { FolioCheck } from '../src/core/folio'

const extra: FolioCheck = {
  id: 'notes',
  scope: 'project',
  run: () => [],
}

describe('Folio check registry', () => {
  it('registers the migrated and first checks', () => {
    expect(defaultFolioRegistry.checks.map((check) => check.id)).toEqual([
      'format',
      'similar-duplicate',
      'references',
      'hr-script',
      'scope-glob',
    ])
  })

  it('lets a new check join without changing the others', () => {
    const registry = createFolioRegistry({ checks: [...defaultFolioRegistry.checks, extra] })
    expect(findFolioCheck(registry, 'notes')).toBe(extra)
    expect(registry.checks).toHaveLength(defaultFolioRegistry.checks.length + 1)
  })

  it('rejects a duplicate check id', () => {
    expect(() => createFolioRegistry({ checks: [extra, extra] })).toThrow(/Duplicate check/)
  })
})

describe('Folio action registry', () => {
  it('lists the four review actions and never a confirm or edit action', () => {
    expect(FOLIO_ACTIONS.map((action) => action.id)).toEqual(['open-item', 'open-source-line', 'mark-superseded', 'dismiss'])
    expect(FOLIO_ACTIONS.every((action) => action.confirms === false && action.edits === false)).toBe(true)
    expect(findFolioAction('dismiss')?.id).toBe('dismiss')
  })
})
