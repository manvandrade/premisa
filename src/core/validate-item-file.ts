import { readFileSync } from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { isMap, isNode, isScalar, isSeq, LineCounter, parse, parseDocument, type Node } from 'yaml'
import { DEFAULT_ID_PREFIXES, readIdPrefixes, type IdPrefixes } from './id-prefixes'
import { itemSchemaFor, type Item } from './item'

export type ItemError = {
  file: string
  line: number
  field: string
  message: string
}

export type FieldLines = Readonly<Record<string, number>>

export type ValidateItemResult =
  | { ok: true; item: Item; body: string; lines: FieldLines }
  | { ok: false; errors: ItemError[] }

export function formatItemError(error: ItemError): string {
  return `${error.file}:${error.line}: ${error.field}: ${error.message}`
}

export function validateItemFile(filePath: string): ValidateItemResult {
  let raw: string
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch (error) {
    const message = error instanceof Error ? error.message : 'File could not be read'
    return { ok: false, errors: [{ file: filePath, line: 1, field: 'file', message }] }
  }

  let yamlText = ''
  const parsed = matter(raw, {
    engines: {
      yaml: {
        parse(input: string) {
          yamlText = input
          return {}
        },
      },
    },
  })

  if (yamlText.trim() === '') {
    return {
      ok: false,
      errors: [{ file: filePath, line: 1, field: 'yaml', message: 'Frontmatter is missing' }],
    }
  }

  const lineCounter = new LineCounter()
  // gray-matter splits the closing fence on `\n---`, so the last CRLF leaves a CR on the final scalar.
  const doc = parseDocument(yamlText.replace(/\r/g, ''), { lineCounter })
  const offset = lineOffset(raw, yamlText)

  if (doc.errors.length > 0) {
    return {
      ok: false,
      errors: doc.errors.map((error) => ({
        file: filePath,
        line: toFileLine(error.linePos?.[0]?.line ?? 1, offset),
        field: 'yaml',
        message: error.message,
      })),
    }
  }

  const data = doc.toJS()
  const schema = itemSchemaFor(prefixesNear(filePath)).safeParse(data)
  const errors: ItemError[] = []

  if (!schema.success) {
    for (const issue of schema.error.issues) {
      // A strict object reports an unknown key with an empty path. Point at that key.
      if (issue.code === 'unrecognized_keys' && issue.path.length === 0) {
        for (const key of issue.keys) {
          errors.push({
            file: filePath,
            line: locate(doc.contents, [key], lineCounter, offset),
            field: key,
            message: issue.message,
          })
        }
        continue
      }
      errors.push({
        file: filePath,
        line: locate(doc.contents, issue.path, lineCounter, offset),
        field: formatField(issue.path),
        message: issue.message,
      })
    }
  }

  const id = isRecord(data) && typeof data.id === 'string' ? data.id : undefined
  const filename = path.basename(filePath, '.md')
  if (id !== undefined && id !== filename) {
    errors.push({
      file: filePath,
      line: locate(doc.contents, ['id'], lineCounter, offset),
      field: 'id',
      message: 'Filename does not match id',
    })
  }

  if (!schema.success || errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    item: schema.data,
    body: parsed.content,
    lines: collectLines(doc.contents, lineCounter, offset),
  }
}

function lineOffset(fileText: string, yamlText: string): number {
  const index = fileText.indexOf(yamlText)
  if (index < 0) return 1
  return fileText.slice(0, index).split('\n').length
}

function toFileLine(yamlLine: number, offset: number): number {
  const line = yamlLine + offset - 1
  return line > 0 ? line : 1
}

function formatField(issuePath: readonly PropertyKey[]): string {
  if (issuePath.length === 0) return 'item'
  return issuePath
    .map((part, index) => (typeof part === 'number' ? `.${part}` : index === 0 ? String(part) : `.${String(part)}`))
    .join('')
}

function locate(
  contents: Node | null,
  issuePath: readonly PropertyKey[],
  lineCounter: LineCounter,
  offset: number,
): number {
  let lastLine = startLine(contents, lineCounter, offset)
  let current: Node | null = contents

  for (let index = 0; index < issuePath.length; index += 1) {
    const part = issuePath[index]
    const isLast = index === issuePath.length - 1

    if (isMap(current) && typeof part === 'string') {
      const pair = current.items.find((item) => isScalar(item.key) && item.key.value === part)
      if (!pair) return lastLine

      const keyStart = isNode(pair.key) ? pair.key.range?.[0] : undefined
      if (isLast && keyStart !== undefined) return toFileLine(lineCounter.linePos(keyStart).line, offset)

      const valueNode = isNode(pair.value) ? pair.value : null
      const valueStart = valueNode?.range?.[0]
      if (valueStart !== undefined) lastLine = toFileLine(lineCounter.linePos(valueStart).line, offset)
      else if (keyStart !== undefined) lastLine = toFileLine(lineCounter.linePos(keyStart).line, offset)
      current = valueNode
      continue
    }

    if (isSeq(current) && typeof part === 'number') {
      const item = current.items[part]
      if (!isNode(item)) return lastLine
      const itemStart = item.range?.[0]
      if (itemStart !== undefined) lastLine = toFileLine(lineCounter.linePos(itemStart).line, offset)
      if (isLast) return lastLine
      current = item
      continue
    }

    return lastLine
  }

  return lastLine
}

function collectLines(contents: Node | null, lineCounter: LineCounter, offset: number): FieldLines {
  const lines: Record<string, number> = {}
  walkLines(contents, [], lines, lineCounter, offset)
  return lines
}

function walkLines(
  node: Node | null,
  issuePath: PropertyKey[],
  lines: Record<string, number>,
  lineCounter: LineCounter,
  offset: number,
): void {
  if (isMap(node)) {
    for (const pair of node.items) {
      if (!isScalar(pair.key) || typeof pair.key.value !== 'string') continue
      const nextPath = [...issuePath, pair.key.value]
      const keyStart = pair.key.range?.[0]
      if (keyStart !== undefined) lines[formatField(nextPath)] = toFileLine(lineCounter.linePos(keyStart).line, offset)
      if (isNode(pair.value)) walkLines(pair.value, nextPath, lines, lineCounter, offset)
    }
    return
  }

  if (!isSeq(node)) return

  node.items.forEach((item, index) => {
    if (!isNode(item)) return
    const nextPath = [...issuePath, index]
    const itemStart = item.range?.[0]
    if (itemStart !== undefined) lines[formatField(nextPath)] = toFileLine(lineCounter.linePos(itemStart).line, offset)
    walkLines(item, nextPath, lines, lineCounter, offset)
  })
}

function startLine(node: Node | null, lineCounter: LineCounter, offset: number): number {
  const start = node?.range?.[0]
  if (start === undefined) return 1
  return toFileLine(lineCounter.linePos(start).line, offset)
}

function prefixesNear(filePath: string): IdPrefixes {
  const configPath = path.join(path.dirname(filePath), '..', 'config.yml')
  try {
    const data = parse(readFileSync(configPath, 'utf8'))
    if (isRecord(data)) return readIdPrefixes(data)
  } catch {
    return DEFAULT_ID_PREFIXES
  }
  return DEFAULT_ID_PREFIXES
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
