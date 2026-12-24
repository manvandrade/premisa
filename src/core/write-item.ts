import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { Document } from 'yaml'
import { loadConfig } from './config'
import { DEFAULT_ID_PREFIXES, readIdPrefixes } from './id-prefixes'
import { itemSchemaFor, type Item } from './item'
import { itemFile } from './paths'
import { assertInsideProject, ProjectPathError } from './project-path'
import { formatItemError, validateItemFile, type FieldLines, type ValidateItemResult } from './validate-item-file'

const ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/
const STATUS_LINE = /^(\s*status\s*:\s*)(["']?)(propuesto|confirmado)\2(.*)$/

export const KEY_ORDER: Record<Item['type'], readonly string[]> = {
  BR: ['id', 'type', 'title', 'status', 'superseded_by', 'severity', 'scope', 'origin', 'review_note', 'when', 'then', 'applies_to', 'flow', 'order', 'related', 'source'],
  AR: ['id', 'type', 'title', 'status', 'superseded_by', 'severity', 'scope', 'origin', 'review_note', 'layer', 'kind', 'stance', 'decision', 'reason', 'rejected_alternative', 'related', 'source'],
  DT: ['id', 'type', 'title', 'status', 'superseded_by', 'severity', 'scope', 'origin', 'review_note', 'definition', 'fields', 'relations', 'related', 'source'],
  HR: ['id', 'type', 'title', 'status', 'superseded_by', 'severity', 'scope', 'origin', 'review_note', 'command', 'when', 'related', 'source'],
}

type ValidItem = Extract<ValidateItemResult, { ok: true }>

export type RewriteItemResult = { ok: true; file: string } | { ok: false; file: string; message: string }

export type ConfirmItemCode = 'not-found' | 'invalid-id' | 'already-confirmed' | 'invalid-file' | 'invalid-supersede'

export type ConfirmItemResult =
  | { ok: true; changed: true; file: string }
  | { ok: true; changed: false; file: string; code: 'already-confirmed'; message: string }
  | { ok: false; file: string; code: Exclude<ConfirmItemCode, 'already-confirmed'>; message: string }

export type WriteItemCode = 'invalid' | 'already-exists' | 'not-proposed'

export type WriteItemResult = { ok: true; file: string } | { ok: false; code: WriteItemCode; message: string }

export type DiscardItemCode = 'not-found' | 'invalid-id' | 'invalid-file' | 'confirmed'

export type DiscardItemResult =
  | { ok: true; file: string }
  | { ok: false; file: string; code: DiscardItemCode; message: string }

/**
 * 1-based line in the item file for a field recorded by `validateItemFile`.
 *
 * That map already counts the opening `---` fence: the fence is file line 1,
 * so the first key is file line 2. `lines.status` is the status line in the
 * file. Adding 1 here would skip it.
 */
export function fieldFileLine(lines: FieldLines, field: string): number | undefined {
  const line = lines[field]
  if (line === undefined || !Number.isInteger(line) || line < 1) return undefined
  return line
}

export function rewriteItem(dir: string, id: string): RewriteItemResult {
  const located = locateItem(dir, id)
  if (!located.ok) return { ok: false, file: located.file, message: located.message }

  const written = writeContained(dir, located.file, readFileSync(located.file))
  if (!written.ok) return { ok: false, file: located.file, message: written.message }
  return { ok: true, file: located.file }
}

export function confirmItem(dir: string, id: string, options: { supersedes?: readonly string[] } = {}): ConfirmItemResult {
  const located = locateItem(dir, id)
  if (!located.ok) return located
  const { file, item } = located

  if (item.item.status === 'confirmado') {
    return { ok: true, changed: false, file, code: 'already-confirmed', message: `${id} is already confirmado` }
  }

  const fileLine = fieldFileLine(item.lines, 'status')
  if (fileLine === undefined) {
    return { ok: false, file, code: 'invalid-file', message: `Status line was not found for ${id}` }
  }

  const next = replaceStatusLine(readFileSync(file, 'utf8'), fileLine, 'propuesto', 'confirmado')
  if (next === undefined) {
    return { ok: false, file, code: 'invalid-file', message: `Status line ${fileLine} does not contain propuesto` }
  }

  const supersedePlans: { file: string; next: string }[] = []
  const seen = new Set<string>()
  for (const targetId of options.supersedes ?? []) {
    if (seen.has(targetId)) continue
    seen.add(targetId)
    const planned = planSupersede(dir, id, targetId)
    if (!planned.ok) return planned
    supersedePlans.push({ file: planned.file, next: planned.next })
  }

  const written = writeContained(dir, file, next)
  if (!written.ok) return { ok: false, file, code: 'invalid-file', message: written.message }
  for (const plan of supersedePlans) {
    const superseded = writeContained(dir, plan.file, plan.next)
    if (!superseded.ok) return { ok: false, file: plan.file, code: 'invalid-file', message: superseded.message }
  }
  return { ok: true, changed: true, file }
}

function planSupersede(
  dir: string,
  confirmedId: string,
  targetId: string,
): { ok: true; file: string; next: string } | Extract<ConfirmItemResult, { ok: false }> {
  if (targetId === confirmedId) {
    return { ok: false, file: targetId, code: 'invalid-supersede', message: `${targetId} cannot supersede itself` }
  }
  const located = locateItem(dir, targetId)
  if (!located.ok) {
    return {
      ok: false,
      file: located.file,
      code: located.code === 'invalid-file' ? 'invalid-file' : 'invalid-supersede',
      message: located.message,
    }
  }
  if (located.item.item.status !== 'confirmado') {
    return {
      ok: false,
      file: located.file,
      code: 'invalid-supersede',
      message: `${targetId} is not confirmado`,
    }
  }
  const statusLine = fieldFileLine(located.item.lines, 'status')
  if (statusLine === undefined) {
    return { ok: false, file: located.file, code: 'invalid-file', message: `Status line was not found for ${targetId}` }
  }
  const next = writeSupersededBy(
    readFileSync(located.file, 'utf8'),
    statusLine,
    fieldFileLine(located.item.lines, 'superseded_by'),
    confirmedId,
  )
  if (next === undefined) {
    return { ok: false, file: located.file, code: 'invalid-file', message: `superseded_by could not be written for ${targetId}` }
  }
  return { ok: true, file: located.file, next }
}

export function discardItem(dir: string, id: string): DiscardItemResult {
  const located = locateItem(dir, id)
  if (!located.ok) return located
  if (located.item.item.status !== 'propuesto') {
    return {
      ok: false,
      file: located.file,
      code: 'confirmed',
      message: `${id} is confirmado and cannot be discarded`,
    }
  }

  const removed = removeContained(dir, located.file)
  if (!removed.ok) return { ok: false, file: located.file, code: 'invalid-file', message: removed.message }
  return { ok: true, file: located.file }
}

export type SetStatusCode = 'not-found' | 'invalid-id' | 'invalid-file' | 'unchanged' | 'invalid-note'

export type SetStatusResult =
  | { ok: true; file: string; previous: Item['status'] }
  | { ok: false; file: string; code: SetStatusCode; message: string }

type StatusPlan = { file: string; previous: Item['status']; next: string }

function planStatus(
  dir: string,
  id: string,
  status: Item['status'],
  note?: string,
): { ok: true; plan: StatusPlan } | Extract<SetStatusResult, { ok: false }> {
  const located = locateItem(dir, id)
  if (!located.ok) return located
  const { file, item } = located
  const previous = item.item.status
  const reason = note?.trim() ?? ''

  if (previous === status) return { ok: false, file, code: 'unchanged', message: `${id} is already ${status}` }
  if (reason !== '' && status !== 'propuesto') {
    return { ok: false, file, code: 'invalid-note', message: 'review_note is only written when an item goes back to propuesto' }
  }

  const statusLine = fieldFileLine(item.lines, 'status')
  if (statusLine === undefined) return { ok: false, file, code: 'invalid-file', message: `Status line was not found for ${id}` }

  const raw = readFileSync(file, 'utf8')
  let next = replaceStatusLine(raw, statusLine, previous, status)
  if (next === undefined) return { ok: false, file, code: 'invalid-file', message: `Status line ${statusLine} does not contain ${previous}` }

  if (reason !== '') {
    next = writeReviewNote(next, statusLine, fieldFileLine(item.lines, 'review_note'), reason)
    if (next === undefined) return { ok: false, file, code: 'invalid-file', message: `review_note could not be written for ${id}` }
  }
  return { ok: true, plan: { file, previous, next } }
}

/**
 * Moves an item between propuesto and confirmado. Only the status line changes,
 * plus one review_note line when a reason is given on the way back to review,
 * so an immediate undo restores the file byte for byte.
 */
export function setItemStatus(dir: string, id: string, status: Item['status'], note?: string): SetStatusResult {
  const planned = planStatus(dir, id, status, note)
  if (!planned.ok) return planned
  const written = writeContained(dir, planned.plan.file, planned.plan.next)
  if (!written.ok) return { ok: false, file: planned.plan.file, code: 'invalid-file', message: written.message }
  return { ok: true, file: planned.plan.file, previous: planned.plan.previous }
}

export type SetStatusesResult =
  | { ok: true; changed: string[] }
  | { ok: false; id: string; file: string; code: SetStatusCode | 'duplicate-id'; message: string }

/** Validates every item first; writes nothing if any of them cannot change. */
export function setItemsStatus(dir: string, ids: readonly string[], status: Item['status'], note?: string): SetStatusesResult {
  const plans: StatusPlan[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) return { ok: false, id, file: id, code: 'duplicate-id', message: `${id} appears twice` }
    seen.add(id)
    const planned = planStatus(dir, id, status, note)
    if (!planned.ok) return { ...planned, id }
    plans.push(planned.plan)
  }
  const safeFiles: string[] = []
  for (const plan of plans) {
    const safe = contained(dir, plan.file)
    if (!safe.ok) return { ok: false, id: ids[0] ?? '', file: plan.file, code: 'invalid-file', message: safe.message }
    safeFiles.push(safe.file)
  }
  plans.forEach((plan, index) => writeFileAtomic(safeFiles[index]!, plan.next))
  return { ok: true, changed: [...ids] }
}

export function writeItem(dir: string, item: unknown, body = ''): WriteItemResult {
  const loaded = loadConfig(dir)
  const prefixes = loaded.ok ? readIdPrefixes(loaded.config as Record<string, unknown>) : DEFAULT_ID_PREFIXES
  const parsed = itemSchemaFor(prefixes).safeParse(item)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue === undefined || issue.path.length === 0 ? 'item' : issue.path.map(String).join('.')
    return { ok: false, code: 'invalid', message: `${field}: ${issue?.message ?? 'Invalid item'}` }
  }

  const value = parsed.data
  const file = itemPath(dir, value.id)
  if (file === undefined) return { ok: false, code: 'invalid', message: `Invalid id ${value.id}` }

  if (existsSync(file)) {
    const current = validateItemFile(file)
    if (current.ok && current.item.status === 'confirmado') {
      return { ok: false, code: 'already-exists', message: `Confirmed item ${value.id} cannot be overwritten` }
    }
    return { ok: false, code: 'already-exists', message: `Item ${value.id} already exists` }
  }

  if (value.status === 'confirmado') {
    return { ok: false, code: 'not-proposed', message: `New item ${value.id} must start as propuesto` }
  }

  const itemsDir = path.dirname(file)
  if (!existsSync(itemsDir)) return { ok: false, code: 'invalid', message: `Items directory not found: ${itemsDir}` }

  const written = writeContained(dir, file, renderItem(value, body))
  if (!written.ok) return { ok: false, code: 'invalid', message: written.message }
  return { ok: true, file }
}

function locateItem(
  dir: string,
  id: string,
):
  | { ok: true; file: string; item: ValidItem }
  | { ok: false; file: string; code: 'invalid-id' | 'not-found' | 'invalid-file'; message: string } {
  const file = itemPath(dir, id)
  if (file === undefined) return { ok: false, file: id, code: 'invalid-id', message: `Invalid id ${id}` }
  const safe = contained(dir, file)
  if (!safe.ok) return { ok: false, file, code: 'invalid-file', message: safe.message }
  if (!existsSync(safe.file)) return { ok: false, file, code: 'not-found', message: `Item ${id} not found` }

  const item = validateItemFile(safe.file)
  if (!item.ok) {
    const error = item.errors[0]
    return { ok: false, file, code: 'invalid-file', message: error ? formatItemError(error) : 'Invalid item' }
  }
  return { ok: true, file: safe.file, item }
}

function itemPath(dir: string, id: string): string | undefined {
  if (!ID_PATTERN.test(id)) return undefined
  return path.resolve(itemFile(dir, id))
}

function replaceStatusLine(raw: string, fileLine: number, from: Item['status'], to: Item['status']): string | undefined {
  const range = lineRange(raw, fileLine)
  if (range === undefined) return undefined

  const match = STATUS_LINE.exec(raw.slice(range.start, range.end))
  if (!match || match[3] !== from) return undefined

  const next = `${match[1] ?? ''}${match[2] ?? ''}${to}${match[2] ?? ''}${match[4] ?? ''}`
  return raw.slice(0, range.start) + next + raw.slice(range.end)
}

/**
 * Writes `review_note` on its own line. An existing note (and any indented
 * continuation lines) is replaced in place; otherwise the line goes right
 * below the status line. Nothing else in the frontmatter moves.
 */
function writeReviewNote(raw: string, statusLine: number, noteLine: number | undefined, note: string): string | undefined {
  const newline = raw.includes('\r\n') ? '\r\n' : '\n'
  const rendered = `review_note: ${JSON.stringify(note)}`
  if (noteLine !== undefined) {
    const range = lineRange(raw, noteLine)
    if (range === undefined) return undefined
    let end = range.end
    let next = noteLine + 1
    for (;;) {
      const following = lineRange(raw, next)
      if (following === undefined || !/^\s+\S/.test(raw.slice(following.start, following.end))) break
      end = following.end
      next += 1
    }
    return raw.slice(0, range.start) + rendered + raw.slice(end)
  }
  const range = lineRange(raw, statusLine)
  if (range === undefined) return undefined
  return raw.slice(0, range.end) + newline + rendered + raw.slice(range.end)
}

/**
 * Writes `superseded_by` on its own line. An existing value is replaced in place;
 * otherwise the line goes right below the status line. Nothing else in the file moves.
 */
function writeSupersededBy(raw: string, statusLine: number, fieldLine: number | undefined, targetId: string): string | undefined {
  const newline = raw.includes('\r\n') ? '\r\n' : '\n'
  const rendered = `superseded_by: ${targetId}`
  if (fieldLine !== undefined) {
    const range = lineRange(raw, fieldLine)
    if (range === undefined) return undefined
    return raw.slice(0, range.start) + rendered + raw.slice(range.end)
  }
  const range = lineRange(raw, statusLine)
  if (range === undefined) return undefined
  return raw.slice(0, range.end) + newline + rendered + raw.slice(range.end)
}

function lineRange(raw: string, fileLine: number): { start: number; end: number } | undefined {
  let line = 1
  let start = 0
  for (let index = 0; index <= raw.length; index += 1) {
    const atEnd = index === raw.length
    if (!atEnd && raw[index] !== '\n') continue
    if (line === fileLine) {
      const end = index > start && raw[index - 1] === '\r' ? index - 1 : index
      return { start, end }
    }
    if (atEnd) return undefined
    line += 1
    start = index + 1
  }
  return undefined
}

function renderItem(item: Item, body: string): string {
  const doc = new Document()
  const record = item as unknown as Record<string, unknown>
  for (const key of KEY_ORDER[item.type]) {
    if (record[key] !== undefined) doc.set(key, record[key])
  }

  const yamlText = doc.toString({ flowCollectionPadding: false, lineWidth: 0 })
  const tail = body === '' || body.endsWith('\n') ? body : `${body}\n`
  return `---\n${yamlText}---\n${tail}`
}

function contained(dir: string, file: string): { ok: true; file: string } | { ok: false; message: string } {
  try {
    return { ok: true, file: assertInsideProject(dir, file) }
  } catch (error) {
    if (error instanceof ProjectPathError) return { ok: false, message: error.message }
    throw error
  }
}

function writeContained(dir: string, file: string, contents: string | Buffer): { ok: true } | { ok: false; message: string } {
  const safe = contained(dir, file)
  if (!safe.ok) return safe
  writeFileAtomic(safe.file, contents)
  return { ok: true }
}

function removeContained(dir: string, file: string): { ok: true } | { ok: false; message: string } {
  const safe = contained(dir, file)
  if (!safe.ok) return safe
  unlinkSync(safe.file)
  return { ok: true }
}

export function writeFileAtomic(filePath: string, contents: string | Buffer): void {
  const tmp = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`,
  )
  try {
    writeFileSync(tmp, contents)
    renameSync(tmp, filePath)
  } catch (error) {
    try {
      unlinkSync(tmp)
    } catch {
      // The temp file may already be gone.
    }
    throw error
  }
}
