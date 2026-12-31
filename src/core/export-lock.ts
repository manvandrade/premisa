import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { extractPremisaBlock } from './premisa-block'
import { headerIds } from './render-export'
import { lockFile } from './paths'
import { assertInsideProject } from './project-path'
import { hashesWholeFile } from './export-paths'

export { hashesWholeFile }
import { writeFileAtomic } from './write-item'

export type LockEntry = { sha256: string; ids: string[] }

/** Keyed by the generated file's path, relative to the project root. */
export type ExportLock = { version: 1; files: Record<string, LockEntry> }

const EMPTY: ExportLock = { version: 1, files: {} }

/** sha256 of the premisa block (markers included, LF line ends); null when the file has no valid block. */
export function blockHash(content: string): string | null {
  const block = extractPremisaBlock(content)
  return block === null ? null : createHash('sha256').update(block).digest('hex')
}

function contentHash(relativePath: string, content: string): string | null {
  if (hashesWholeFile(relativePath)) return createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex')
  return blockHash(content)
}

/** A missing or unreadable lock reads as empty: the lock only adds information, it never blocks. */
export function readLock(root: string): ExportLock {
  const file = lockFile(root)
  if (!existsSync(file)) return { version: 1, files: {} }
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as unknown
    if (!isRecord(data) || data.version !== 1 || !isRecord(data.files)) return { ...EMPTY, files: {} }
    const files: Record<string, LockEntry> = {}
    for (const [name, entry] of Object.entries(data.files)) {
      if (isRecord(entry) && typeof entry.sha256 === 'string' && Array.isArray(entry.ids) && entry.ids.every((id) => typeof id === 'string')) {
        files[name] = { sha256: entry.sha256, ids: entry.ids as string[] }
      }
    }
    return { version: 1, files }
  } catch {
    return { version: 1, files: {} }
  }
}

/**
 * Records the block of each given file (path → full content). Other entries are kept;
 * `order` lists every known path so the lock keeps a stable order. Writes only on change.
 */
export function updateLock(root: string, contents: Record<string, string>, order: readonly string[]): void {
  const current = readLock(root)
  const files: Record<string, LockEntry> = { ...current.files }
  for (const [name, content] of Object.entries(contents)) {
    const sha256 = contentHash(name, content)
    if (sha256 !== null) files[name] = { sha256, ids: headerIds(content) }
  }
  const known = order.filter((name) => files[name] !== undefined)
  const others = Object.keys(files).filter((name) => !order.includes(name)).sort()
  const next: ExportLock = { version: 1, files: Object.fromEntries([...known, ...others].map((name) => [name, files[name]!])) }
  const text = `${JSON.stringify(next, null, 2)}\n`
  const file = assertInsideProject(root, lockFile(root))
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return
  writeFileAtomic(file, text)
}

/** True when the file has a lock entry and its hashed content no longer matches it (edited by hand). */
export function blockEdited(lock: ExportLock, filePath: string, content: string | null): boolean {
  const entry = lock.files[filePath]
  if (!entry || content === null) return false
  const sha256 = contentHash(filePath, content)
  return sha256 !== null && sha256 !== entry.sha256
}

/** Drops one lock entry after a confirmed orphan delete. */
export function removeLockFile(root: string, filePath: string): void {
  const current = readLock(root)
  if (current.files[filePath] === undefined) return
  const files = { ...current.files }
  delete files[filePath]
  const next: ExportLock = { version: 1, files }
  const text = `${JSON.stringify(next, null, 2)}\n`
  const file = assertInsideProject(root, lockFile(root))
  writeFileAtomic(file, text)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
