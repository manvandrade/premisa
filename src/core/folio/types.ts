import type { Issue } from '../check'
import type { LoadedItem } from '../load-context'
import type { ItemError } from '../validate-item-file'
import type { MessageKey, MessageVars } from '../i18n'

export type FolioScope = 'item' | 'project' | 'export'
export type FolioLevel = 'info' | 'warn' | 'error'
export type FolioAnchor = 'item' | 'source-line' | 'generate'
export type FolioActionId = 'open-item' | 'open-source-line' | 'mark-superseded' | 'dismiss'

export type FolioFinding = {
  checkId: string
  level: FolioLevel
  itemId?: string
  file: string
  line?: number
  messageKey: MessageKey
  params: MessageVars
  anchor: FolioAnchor
  actions: FolioActionId[]
}

export type FolioContext = {
  root: string
  items: LoadedItem[]
  errors: ItemError[]
  issues: Issue[]
}

export type FolioCheck = {
  id: string
  scope: FolioScope
  run(context: FolioContext): FolioFinding[]
}

export type FolioRegistry = {
  readonly checks: readonly FolioCheck[]
}

export type FolioAction = {
  id: FolioActionId
  confirms: false
  edits: false
}

export type PresentedFolioFinding = FolioFinding & { message: string }
