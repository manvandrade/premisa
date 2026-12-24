import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { buildIndex } from './build-index'
import { loadContext, type LoadedItem } from './load-context'
import { projectDir, sourcesDir } from './paths'

export type IssueCode =
  | 'invalid'
  | 'duplicate-id'
  | 'broken-ref'
  | 'missing-source'
  | 'source-line'
  | 'missing-context'

export type Issue = {
  file: string
  line: number
  code: IssueCode
  message: string
}

export type CheckResult = {
  issues: Issue[]
  exitCode: 0 | 1
}

export function formatIssue(issue: Issue): string {
  return `${issue.file}:${issue.line}: ${issue.code}: ${issue.message}`
}

export function runCheck(root: string): CheckResult {
  const loaded = loadContext(root)
  const issues: Issue[] = []

  for (const error of loaded.errors) {
    if (error.field === 'context') {
      issues.push({ file: error.file, line: error.line, code: 'missing-context', message: error.message })
    } else {
      issues.push({
        file: error.file,
        line: error.line,
        code: 'invalid',
        message: `${error.field}: ${error.message}`,
      })
    }
  }

  const index = buildIndex(loaded.items.map((entry) => entry.item))
  const knownIds = new Set(loaded.items.map((entry) => entry.item.id))
  const duplicateIds = new Set(index.duplicates)

  for (const entry of loaded.items) {
    if (duplicateIds.has(entry.item.id)) {
      issues.push({
        file: entry.file,
        line: entry.lines.id ?? 1,
        code: 'duplicate-id',
        message: `Duplicate id ${entry.item.id}`,
      })
    }

    for (const [refIndex, ref] of (entry.item.related ?? []).entries()) {
      if (ref === entry.item.id) {
        issues.push(brokenRef(entry, `related.${refIndex}`, 'related', `Reference ${ref} points at itself`))
      } else if (!knownIds.has(ref)) {
        issues.push(brokenRef(entry, `related.${refIndex}`, 'related', `Reference ${ref} does not exist`))
      }
    }

    if (entry.item.superseded_by !== undefined) {
      const ref = entry.item.superseded_by
      if (ref === entry.item.id) {
        issues.push(brokenRef(entry, 'superseded_by', 'superseded_by', `Reference ${ref} points at itself`))
      } else if (!knownIds.has(ref)) {
        issues.push(brokenRef(entry, 'superseded_by', 'superseded_by', `Reference ${ref} does not exist`))
      }
    }

    if (entry.item.type === 'DT') {
      for (const [relationIndex, relation] of (entry.item.relations ?? []).entries()) {
        if (!knownIds.has(relation.target)) {
          issues.push(
            brokenRef(
              entry,
              `relations.${relationIndex}.target`,
              'relations',
              `Reference ${relation.target} does not exist`,
            ),
          )
        }
      }
    }

    const sourceIssue = checkSource(root, entry)
    if (sourceIssue) issues.push(sourceIssue)
  }

  return { issues, exitCode: issues.length > 0 ? 1 : 0 }
}

function brokenRef(entry: LoadedItem, field: string, fallback: string, message: string): Issue {
  return {
    file: entry.file,
    line: entry.lines[field] ?? entry.lines[fallback] ?? 1,
    code: 'broken-ref',
    message,
  }
}

export type SourceRefCode = 'missing-source' | 'source-line'

export type SourceRefResult = { ok: true } | { ok: false; code: SourceRefCode; message: string }

export function inspectSourceRef(root: string, source: string): SourceRefResult {
  const match = /^(.+)#L([1-9]\d*)$/.exec(source)
  const resolved = match ? resolveSource(root, match[1] ?? '') : undefined
  if (!match || !resolved) {
    return { ok: false, code: 'missing-source', message: 'Source file does not exist' }
  }

  let text: string
  try {
    text = readFileSync(resolved, 'utf8')
  } catch {
    return { ok: false, code: 'missing-source', message: 'Source file does not exist' }
  }

  const sourceLine = Number(match[2])
  if (sourceLine > countLines(text)) {
    return {
      ok: false,
      code: 'source-line',
      message: `Source line ${sourceLine} is past the end of the file`,
    }
  }

  return { ok: true }
}

function checkSource(root: string, entry: LoadedItem): Issue | undefined {
  const line = entry.lines.source ?? 1
  const result = inspectSourceRef(root, entry.item.source)
  if (result.ok) return undefined
  return { file: entry.file, line, code: result.code, message: result.message }
}

function resolveSource(root: string, relative: string): string | undefined {
  if (relative.length === 0 || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) return undefined

  const sources = path.resolve(sourcesDir(root))
  const resolved = path.resolve(projectDir(root), relative)
  const fromSources = path.relative(sources, resolved)
  if (fromSources === '' || fromSources.startsWith('..') || path.isAbsolute(fromSources)) return undefined

  try {
    if (!statSync(resolved).isFile()) return undefined
  } catch {
    return undefined
  }
  return resolved
}

function countLines(text: string): number {
  if (text.length === 0) return 0
  const parts = text.split('\n')
  return text.endsWith('\n') ? parts.length - 1 : parts.length
}
