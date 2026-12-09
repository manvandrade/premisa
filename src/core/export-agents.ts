import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { runCheck, type Issue } from './check'
import type { Item } from './item'
import { loadContext } from './load-context'
import { validateItemFile } from './validate-item-file'
import { KEY_ORDER, writeFileAtomic } from './write-item'

export const AGENTS_MD_TYPES = ['AR', 'HR'] as const
export const START_MARKER = '<!-- premisa:start -->'
export const END_MARKER = '<!-- premisa:end -->'

const EMPTY_BLOCK = 'Sin ítems confirmados todavía'

export type AgentsEntry = {
  item: Item
  body: string
}

export type MergeAgentsResult = { ok: true; content: string } | { ok: false; code: 'invalid-markers' }

export type ExportAgentsResult =
  | { ok: true; changed: false }
  | { ok: true; changed: true; file: string; count: number }
  | { ok: false; code: 'invalid-markers' }
  | { ok: false; code: 'marker-in-content'; id: string; file: string }
  | { ok: false; code: 'check'; issues: Issue[] }

type Prepared = AgentsEntry & { file: string }

export function renderAgentsBlock(entries: readonly AgentsEntry[]): string {
  const selected = entries
    .filter((entry) => entry.item.status === 'confirmado' && isAgentsType(entry.item.type))
    .slice()
    .sort((left, right) => compareIds(left.item.id, right.item.id))

  const lines = [START_MARKER]
  if (selected.length === 0) {
    lines.push(EMPTY_BLOCK)
  } else {
    let firstSection = true
    for (const type of AGENTS_MD_TYPES) {
      const group = selected.filter((entry) => entry.item.type === type)
      if (group.length === 0) continue
      if (!firstSection) lines.push('')
      firstSection = false
      lines.push(`## ${type}`, '')
      group.forEach((entry, index) => {
        if (index > 0) lines.push('')
        lines.push(...renderEntry(entry))
      })
    }
  }
  lines.push(END_MARKER)
  return `${lines.join('\n')}\n`
}

export function mergeAgentsMd(existing: string | null, block: string): MergeAgentsResult {
  if (existing === null || existing.length === 0) return { ok: true, content: withNewline(block, '\n') }

  const newline = existing.includes('\r\n') ? '\r\n' : '\n'
  const rendered = withNewline(block, newline)
  const span = findMarkerSpan(existing)
  if (span === 'invalid') return { ok: false, code: 'invalid-markers' }
  if (span === 'none') {
    const base = existing.endsWith('\n') ? existing : existing + newline
    return { ok: true, content: base + newline + rendered }
  }
  return { ok: true, content: existing.slice(0, span.start) + rendered + existing.slice(span.end) }
}

export function exportAgents(root: string): ExportAgentsResult {
  const resolved = path.resolve(root)
  const check = runCheck(resolved)
  if (check.exitCode !== 0) return { ok: false, code: 'check', issues: check.issues }

  const prepared: Prepared[] = []
  for (const loaded of loadContext(resolved).items) {
    if (loaded.item.status !== 'confirmado' || !isAgentsType(loaded.item.type)) continue
    const parsed = validateItemFile(loaded.file)
    if (!parsed.ok) {
      return {
        ok: false,
        code: 'check',
        issues: parsed.errors.map((error) => ({
          file: error.file,
          line: error.line,
          code: 'invalid',
          message: error.message,
        })),
      }
    }
    prepared.push({ item: parsed.item, body: parsed.body, file: loaded.file })
  }

  const flagged = prepared.find((entry) => containsMarker(entry.item.title) || containsMarker(entry.body))
  if (flagged) return { ok: false, code: 'marker-in-content', id: flagged.item.id, file: flagged.file }

  const agentsFile = path.join(resolved, 'AGENTS.md')
  const existing = existsSync(agentsFile) ? readFileSync(agentsFile, 'utf8') : null
  const merged = mergeAgentsMd(existing, renderAgentsBlock(prepared))
  if (!merged.ok) return { ok: false, code: 'invalid-markers' }
  if (existing !== null && merged.content === existing) return { ok: true, changed: false }

  writeFileAtomic(agentsFile, merged.content)
  return { ok: true, changed: true, file: agentsFile, count: prepared.length }
}

function renderEntry(entry: AgentsEntry): string[] {
  const lines = [`### ${entry.item.id} ${entry.item.title}`]
  const record = entry.item as unknown as Record<string, unknown>
  for (const key of KEY_ORDER[entry.item.type]) {
    if (key === 'id' || key === 'title' || key === 'source') continue
    const value = record[key]
    if (value === undefined) continue
    lines.push(`- ${key}: ${formatField(value)}`)
  }
  lines.push(`- origen: ${entry.item.source}`)
  const body = entry.body.replace(/\r\n/g, '\n').trim()
  if (body.length > 0) {
    lines.push('')
    lines.push(...body.split('\n'))
  }
  return lines
}

function formatField(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry))).join(', ')
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function containsMarker(text: string): boolean {
  return text.includes(START_MARKER) || text.includes(END_MARKER)
}

function isAgentsType(type: string): type is (typeof AGENTS_MD_TYPES)[number] {
  return (AGENTS_MD_TYPES as readonly string[]).includes(type)
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

function withNewline(text: string, newline: '\n' | '\r\n'): string {
  const lf = text.replace(/\r\n/g, '\n')
  return newline === '\n' ? lf : lf.replace(/\n/g, '\r\n')
}

function findMarkerSpan(raw: string): 'none' | 'invalid' | { start: number; end: number } {
  const starts: Array<{ start: number; end: number }> = []
  const ends: Array<{ start: number; end: number }> = []
  let offset = 0
  while (offset <= raw.length) {
    const next = raw.indexOf('\n', offset)
    const lineEnd = next === -1 ? raw.length : next
    const trimmed = raw.slice(offset, lineEnd).replace(/\r$/, '').trim()
    const exclusiveEnd = next === -1 ? raw.length : next + 1
    if (trimmed === START_MARKER) starts.push({ start: offset, end: exclusiveEnd })
    else if (trimmed === END_MARKER) ends.push({ start: offset, end: exclusiveEnd })
    if (next === -1) break
    offset = next + 1
  }

  if (starts.length === 0 && ends.length === 0) return 'none'
  if (starts.length !== 1 || ends.length !== 1) return 'invalid'
  if (ends[0].start < starts[0].start) return 'invalid'
  return { start: starts[0].start, end: ends[0].end }
}
