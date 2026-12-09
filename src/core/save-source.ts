import { randomBytes } from 'node:crypto'
import { existsSync, linkSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const MAX_SOURCE_BYTES = 512 * 1024

export type SaveSourceCode = 'invalid-name' | 'already-exists' | 'invalid-content' | 'too-large'

export type SaveSourceResult =
  | { ok: true; name: string; path: string }
  | { ok: false; code: SaveSourceCode; message: string; path?: string }

export function listSources(root: string): string[] {
  const dir = path.join(root, '.context', 'sources')
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort()
  } catch {
    return []
  }
}

export function saveSource(root: string, name: string, content: string): SaveSourceResult {
  const fileName = sourceFileName(name)
  if (fileName === undefined) {
    return { ok: false, code: 'invalid-name', message: 'Invalid source name' }
  }

  if (content.includes('\0')) {
    return { ok: false, code: 'invalid-content', message: 'Source content must be text' }
  }

  if (Buffer.byteLength(content, 'utf8') > MAX_SOURCE_BYTES) {
    return { ok: false, code: 'too-large', message: 'Source is larger than 512 KiB' }
  }

  const sourcesDir = path.join(root, '.context', 'sources')
  if (!existsSync(sourcesDir)) {
    return { ok: false, code: 'invalid-content', message: `Sources directory not found: ${sourcesDir}` }
  }

  const target = path.join(sourcesDir, fileName)
  const relative = `sources/${fileName}`
  if (existsSync(target)) {
    return { ok: false, code: 'already-exists', message: `Source ${fileName} already exists`, path: relative }
  }

  const published = publishNewFile(target, content)
  if (!published) {
    return { ok: false, code: 'already-exists', message: `Source ${fileName} already exists`, path: relative }
  }
  return { ok: true, name: fileName, path: relative }
}

function sourceFileName(name: string): string | undefined {
  const trimmed = name.trim()
  if (
    trimmed.length === 0 ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    path.isAbsolute(trimmed) ||
    path.win32.isAbsolute(trimmed)
  ) {
    return undefined
  }

  const stem = trimmed.replace(/\.[^.]+$/, '')
  const slug = stem
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return undefined
  return `${slug}.md`
}

function publishNewFile(filePath: string, contents: string): boolean {
  const tmp = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`,
  )
  try {
    writeFileSync(tmp, contents)
    if (existsSync(filePath)) return false
    // A hard link fails when the destination exists, so a source is never replaced.
    linkSync(tmp, filePath)
    return true
  } catch (error) {
    if (isAlreadyExists(error)) return false
    throw error
  } finally {
    try {
      unlinkSync(tmp)
    } catch {
      // The temp file may already be gone.
    }
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST'
}
