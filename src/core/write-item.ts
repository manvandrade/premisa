import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { Document } from 'yaml'
import { loadConfig } from './config'
import { DEFAULT_ID_PREFIXES, readIdPrefixes } from './id-prefixes'
import { itemSchemaFor, type Item } from './item'
import { validateItemFile, type FieldLines, type ValidateItemResult } from './validate-item-file'

const ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/
const PROPOSED_STATUS = /^(\s*status\s*:\s*)(["']?)propuesto\2(.*)$/

export const KEY_ORDER: Record<Item['type'], readonly string[]> = {
  BR: ['id', 'type', 'title', 'status', 'when', 'then', 'applies_to', 'flow', 'order', 'related', 'source'],
  AR: ['id', 'type', 'title', 'status', 'layer', 'kind', 'stance', 'related', 'source'],
  DT: ['id', 'type', 'title', 'status', 'fields', 'relations', 'related', 'source'],
  HR: ['id', 'type', 'title', 'status', 'command', 'when', 'related', 'source'],
}

type ValidItem = Extract<ValidateItemResult, { ok: true }>

export type RewriteItemResult = { ok: true; file: string } | { ok: false; file: string; message: string }

export type ConfirmItemCode = 'not-found' | 'invalid-id' | 'already-confirmed' | 'invalid-file'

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

  writeFileAtomic(located.file, readFileSync(located.file))
  return { ok: true, file: located.file }
}

export function confirmItem(dir: string, id: string): ConfirmItemResult {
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

  const next = replaceStatusLine(readFileSync(file, 'utf8'), fileLine)
  if (next === undefined) {
    return { ok: false, file, code: 'invalid-file', message: `Status line ${fileLine} does not contain propuesto` }
  }

  writeFileAtomic(file, next)
  return { ok: true, changed: true, file }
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

  unlinkSync(located.file)
  return { ok: true, file: located.file }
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

  writeFileAtomic(file, renderItem(value, body))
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
  if (!existsSync(file)) return { ok: false, file, code: 'not-found', message: `Item ${id} not found` }

  const item = validateItemFile(file)
  if (!item.ok) return { ok: false, file, code: 'invalid-file', message: item.errors[0]?.message ?? 'Invalid item' }
  return { ok: true, file, item }
}

function itemPath(dir: string, id: string): string | undefined {
  if (!ID_PATTERN.test(id)) return undefined
  return path.resolve(dir, '.context', 'items', `${id}.md`)
}

function replaceStatusLine(raw: string, fileLine: number): string | undefined {
  const range = lineRange(raw, fileLine)
  if (range === undefined) return undefined

  const match = PROPOSED_STATUS.exec(raw.slice(range.start, range.end))
  if (!match) return undefined

  const next = `${match[1] ?? ''}${match[2] ?? ''}confirmado${match[2] ?? ''}${match[3] ?? ''}`
  return raw.slice(0, range.start) + next + raw.slice(range.end)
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
