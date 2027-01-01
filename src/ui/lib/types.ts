import type { Scope, Severity } from '../../core/severity'

export type { Scope, Severity }

export type ItemType = 'BR' | 'AR' | 'DT' | 'HR'
export type ItemStatus = 'propuesto' | 'confirmado'

export type BoardItem = {
  id: string
  type: ItemType
  title: string
  status: ItemStatus
  /** must or should; the server resolves a missing value to should. */
  severity?: Severity
  /** The item file has no severity key. */
  severityMissing?: true
  scope?: Scope
  origin?: string
  source: string
  modifiedAt: string
  traced: boolean
  when?: string
  then?: string
  appliesTo?: string[]
  flow?: string
  order?: number
  related?: string[]
  supersededBy?: string
  layer?: string
  kind?: 'capa' | 'patron'
  stance?: 'usar' | 'evitar'
  decision?: string
  reason?: string
  rejectedAlternative?: string
  definition?: string
  command?: string
  body?: string
  document?: string
  fields?: { name: string; type: string; rule?: string }[]
  relations?: { target: string; cardinality: string }[]
  sourcePreview?: SourcePreview
  reviewNote?: string
}

export type SourcePreview = {
  file: string
  focus: number
  lines: { number: number; text: string }[]
}

export type RejectedItem = {
  id: string
  type: ItemType | null
  title: string
  field: string
  value?: string
  line: number
  message: string
  command?: string
}

export type Reviewer = {
  name: string | null
  email: string | null
}

export type ItemIssue = {
  file: string
  line: number
  code: string
  message: string
}

export type FolioActionId = 'open-item' | 'open-source-line' | 'mark-superseded' | 'dismiss'

export type FolioFinding = {
  checkId: string
  level: 'info' | 'warn' | 'error'
  itemId?: string
  file: string
  line?: number
  messageKey: string
  params: Record<string, string | number>
  anchor: 'item' | 'source-line' | 'generate'
  actions: FolioActionId[]
  message: string
}

export type Summary = {
  byType: Record<ItemType, number>
  byStatus: Record<ItemStatus, number>
}

/** Destination id → on/off (ids come from the export registry). */
export type Destinations = Record<string, boolean>

export type IdPrefixes = Record<ItemType, string>

/** Export adapter id (agents, constitution, brief…). */
export type ExportDocName = string

export type DocStaleness = {
  generated: boolean
  stale: boolean
  cited: string[]
  entering: string[]
  leaving: { id: string; reason: 'proposed' | 'moved' | 'removed' | 'superseded' }[]
  edited: boolean
  orphan?: boolean
}

export type ExportStaleness = { stale: boolean; byDoc: Record<ExportDocName, DocStaleness> }

export type BoardData = {
  project: string
  layers: string[]
  language?: string
  /** Language of generated export labels. Missing config language stays Spanish. */
  exportLanguage?: 'es' | 'en'
  /** Producto text from config.yml, used by the brief. */
  product?: string
  destinations?: Destinations
  /** False until config.yml lists the destinations: Generar asks once. */
  destinationsChosen?: boolean
  /** Preselection for that question, from what the repo has (.specify/, CLAUDE.md…). */
  suggestedDestinations?: Destinations
  idPrefixes?: IdPrefixes
  items: BoardItem[]
  issues: ItemIssue[]
  findings?: FolioFinding[]
  rejected?: RejectedItem[]
  reviewer?: Reviewer
  exports?: ExportStaleness
  summary: Summary
}
