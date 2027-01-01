export { buildIndex, type ContextIndex } from './build-index'
export {
  formatIssue,
  inspectSourceRef,
  runCheck,
  type CheckResult,
  type Issue,
  type IssueCode,
  type SourceRefCode,
  type SourceRefResult,
} from './check'
export { configSchema, loadConfig, type ContextConfig, type LoadConfigResult } from './config'
export {
  ARCHITECTURE_KINDS,
  ARCHITECTURE_STANCES,
  DEFAULT_LANGUAGE,
  dictionaries,
  destinationDetail,
  exportLanguage,
  isSupportedLanguage,
  ITEM_STATUSES,
  kindLabel,
  QUALITY_WHENS,
  resolveLanguage,
  stanceLabel,
  statusLabel,
  SUPPORTED_LANGUAGES,
  t,
  severityLabelFor,
  whenLabel,
  type ArchitectureKind,
  type ArchitectureStance,
  type ItemStatus,
  type MessageKey,
  type MessageVars,
  type QualityWhen,
  type SupportedLanguage,
} from './i18n'
export { buildExtractPrompt } from './extract-prompt'
export { defaultRegistry } from './adapters'
export {
  adapterEnabled,
  adaptersForItem,
  configuredDestinations,
  createExportRegistry,
  enabledAdapters,
  findAdapter,
  type Destinations,
  type ExportAdapter,
  type ExportDestination,
  type ExportRegistry,
} from './export-registry'
export { END_MARKER, START_MARKER, mergePremisaBlock, type MergeBlockResult } from './premisa-block'
export { readExportFiles, writeExports, type ExportFiles, type WriteExportsResult } from './write-exports'
export { createDemo, type CreateDemoResult } from './create-demo'
export { initContext, type InitContextOptions, type InitContextResult } from './init-context'
export {
  behindFormatHint,
  CURRENT_FORMAT_VERSION,
  CONTEXT_GITIGNORE,
  writeContextGitignore,
  ensureCurrentFormat,
  formatMigrations,
  getProjectFormat,
  migrateProject,
  newerFormatMessage,
  readFormatStatus,
  type AppliedMigration,
  type FormatState,
  type FormatStatus,
  type MigrateResult,
  type ProjectFormat,
} from './migrations'
export { isSuperseded, itemSchema, type Item } from './item'
export { DEFAULT_SEVERITY, itemSeverity, parseScopeInput, SEVERITIES, severityLabel, type Scope, type Severity } from './severity'
export { loadContext, type LoadContextResult, type LoadedItem } from './load-context'
export { nextFreeId, type ItemType, type NextFreeIdCode, type NextFreeIdResult } from './next-id'
export { listSources, saveSource, MAX_SOURCE_BYTES, type SaveSourceCode, type SaveSourceResult } from './save-source'
export {
  formatItemError,
  validateItemFile,
  type FieldLines,
  type ItemError,
  type ValidateItemResult,
} from './validate-item-file'
export {
  confirmItem,
  discardItem,
  fieldFileLine,
  rewriteItem,
  writeFileAtomic,
  writeItem,
  KEY_ORDER,
  setItemStatus,
  setItemsStatus,
  type SetStatusCode,
  type SetStatusResult,
  type SetStatusesResult,
  type ConfirmItemCode,
  type ConfirmItemResult,
  type DiscardItemCode,
  type DiscardItemResult,
  type RewriteItemResult,
  type WriteItemCode,
  type WriteItemResult,
} from './write-item'
export { presentBoard, type BoardView, type BoardViewItem, type RejectedItem, type SourcePreview } from './present-board'
export { readReviewer, type Reviewer } from './read-reviewer'
export { confirmedOverlaps, sameLineGroups } from './review-checks'
export {
  FOLIO_ACTIONS,
  createFolioRegistry,
  defaultFolioRegistry,
  findFolioAction,
  findFolioCheck,
  formatFolioFinding,
  presentFolioFinding,
  runFolio,
  type FolioActionId,
  type FolioCheck,
  type FolioFinding,
  type FolioRegistry,
  type PresentedFolioFinding,
} from './folio'
export { citedIds, exportStaleness, type ExportStaleness, type DocStaleness } from './export-staleness'
