import {
  ARCHITECTURE_KINDS,
  ARCHITECTURE_STANCES,
  ITEM_STATUSES,
  QUALITY_WHENS,
  SEVERITY_VALUES,
  kindLabel,
  severityLabelFor,
  stanceLabel,
  statusLabel,
  whenLabel,
  type ArchitectureKind,
  type ArchitectureStance,
  type ItemStatus,
  type QualityWhen,
  type SeverityValue,
  type SupportedLanguage,
} from '../../core/i18n'
import type { ItemType } from './types'

type FrontmatterKey = 'status' | 'kind' | 'stance' | 'when' | 'severity'

function isItemStatus(value: string): value is ItemStatus {
  return (ITEM_STATUSES as readonly string[]).includes(value)
}

function isArchitectureKind(value: string): value is ArchitectureKind {
  return (ARCHITECTURE_KINDS as readonly string[]).includes(value)
}

function isArchitectureStance(value: string): value is ArchitectureStance {
  return (ARCHITECTURE_STANCES as readonly string[]).includes(value)
}

function isQualityWhen(value: string): value is QualityWhen {
  return (QUALITY_WHENS as readonly string[]).includes(value)
}

function isSeverityValue(value: string): value is SeverityValue {
  return (SEVERITY_VALUES as readonly string[]).includes(value)
}

function labelFor(key: FrontmatterKey, value: string, lang: SupportedLanguage, type: ItemType): string | undefined {
  if (key === 'status' && isItemStatus(value)) return statusLabel(lang, value)
  if (key === 'kind' && isArchitectureKind(value)) return kindLabel(lang, value)
  if (key === 'stance' && isArchitectureStance(value)) return stanceLabel(lang, value)
  if (key === 'severity' && isSeverityValue(value)) return severityLabelFor(value, lang)
  if (key === 'when' && type === 'HR' && isQualityWhen(value)) return whenLabel(lang, value)
  return undefined
}

/** Replaces a known schema value on one YAML line. Unknown keys and free text stay as written. */
function presentFrontmatterLine(line: string, lang: SupportedLanguage, type: ItemType): string {
  const match = /^([ \t]*)(status|kind|stance|when|severity)([ \t]*:[ \t]*)(.*)$/.exec(line)
  if (!match) return line
  const indent = match[1] ?? ''
  const key = match[2] as FrontmatterKey
  const separator = match[3] ?? ': '
  const rest = match[4] ?? ''
  const quoted = /^(['"])(.*)\1(.*)$/.exec(rest)
  const rawValue = quoted ? (quoted[2] ?? '') : rest.replace(/\s+#.*$/, '').trimEnd()
  const suffix = quoted ? (quoted[3] ?? '') : rest.slice(rawValue.length)
  const label = labelFor(key, rawValue, lang, type)
  if (label === undefined) return line
  const quote = quoted?.[1] ?? ''
  return `${indent}${key}${separator}${quote}${label}${quote}${suffix}`
}

/**
 * Display copy of an item file: schema values in the frontmatter use the UI language.
 * The Markdown body is never rewritten. Copy and disk keep the original document.
 */
export function presentItemDocument(document: string | undefined, lang: SupportedLanguage, type: ItemType): string {
  if (!document) return ''
  const newline = document.includes('\r\n') ? '\r\n' : '\n'
  if (!document.startsWith(`---${newline}`) && document !== '---') return document
  const afterOpen = document.slice(3 + newline.length)
  const close = afterOpen.search(new RegExp(`(?:^|${newline === '\r\n' ? '\\r\\n' : '\\n'})---`))
  if (close === -1) return document
  const frontmatter = afterOpen.slice(0, close)
  const rest = afterOpen.slice(close)
  const presented = frontmatter
    .split(newline)
    .map((line) => presentFrontmatterLine(line, lang, type))
    .join(newline)
  return `---${newline}${presented}${rest}`
}
