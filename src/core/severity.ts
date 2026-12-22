import { DEFAULT_LANGUAGE, severityLabelFor } from './i18n'

export const SEVERITIES = ['must', 'should'] as const

export type Severity = (typeof SEVERITIES)[number]

/** An item without severity is read as should (and flagged in review). */
export const DEFAULT_SEVERITY: Severity = 'should'

/** How the UI reads each value. The file keeps must / should. English until the UI reads the project language. */
export const severityLabel: Readonly<Record<Severity, string>> = {
  must: severityLabelFor('must', DEFAULT_LANGUAGE),
  should: severityLabelFor('should', DEFAULT_LANGUAGE),
}

export function itemSeverity(item: { severity?: Severity }): Severity {
  return item.severity ?? DEFAULT_SEVERITY
}

/** `global` or a list of globs such as `src/pagos/**`. Stored only in v1. */
export type Scope = 'global' | string[]

/** Text typed in the UI: empty → no scope, `global` → global, otherwise comma-separated globs. */
export function parseScopeInput(text: string): Scope | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  if (trimmed.toLowerCase() === 'global') return 'global'
  const globs = trimmed
    .split(',')
    .map((glob) => glob.trim())
    .filter((glob) => glob.length > 0)
  return globs.length > 0 ? globs : undefined
}
