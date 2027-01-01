import type { FolioAction, FolioActionId } from './types'

/** Review actions. None of them confirm or edit an item. */
export const FOLIO_ACTIONS: readonly FolioAction[] = [
  { id: 'open-item', confirms: false, edits: false },
  { id: 'open-source-line', confirms: false, edits: false },
  { id: 'mark-superseded', confirms: false, edits: false },
  { id: 'dismiss', confirms: false, edits: false },
]

export function findFolioAction(id: string): FolioAction | undefined {
  return FOLIO_ACTIONS.find((action) => action.id === id)
}

export function isFolioActionId(value: string): value is FolioActionId {
  return FOLIO_ACTIONS.some((action) => action.id === value)
}
