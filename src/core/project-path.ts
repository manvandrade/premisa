import { lstatSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { isCopilotInstructionPath, isGrokRulePath } from './export-paths'

export { hashesWholeFile, isOwnedExportPath } from './export-paths'

/**
 * Writes from the server and generate stay inside the project:
 * `.premisa/`, `.specify/memory/constitution.md`, `AGENTS.md`, `CLAUDE.md`,
 * `.cursor/rules/premisa*.mdc` (rules root only), `.github/copilot-instructions.md`
 * and `.github/instructions/premisa*.instructions.md`.
 * A path with `..`, an absolute path, or a symlink that leaves the project is refused.
 */
const MESSAGE = 'Path escaped the project'

export class ProjectPathError extends Error {
  constructor(message = MESSAGE) {
    super(message)
    this.name = 'ProjectPathError'
  }
}

export type ContainedPath = { ok: true; file: string } | { ok: false; message: string }

const SHIPPED_FILES = new Set(['AGENTS.md', 'CLAUDE.md', '.specify/memory/constitution.md', '.github/copilot-instructions.md'])

/** True for a relative path the shipped destinations are allowed to write. */
export function isAllowedProjectWrite(relativePath: string): boolean {
  const normalized = relativePath.replaceAll('\\', '/')
  if (SHIPPED_FILES.has(normalized)) return true
  if (isGrokRulePath(normalized) || isCopilotInstructionPath(normalized)) return true
  return normalized === '.premisa' || normalized.startsWith('.premisa/')
}

/** Resolve a relative write. Rejects `..`, absolute paths and symlinks that leave the project. */
export function resolveContainedPath(root: string, relativePath: string): ContainedPath {
  if (!isSafeRelative(relativePath)) return refused()
  return containProjectPath(root, path.resolve(path.resolve(root), relativePath))
}

/** An absolute path our own code built. Rejects anything that leaves the project, including through a symlink. */
export function containProjectPath(root: string, filePath: string): ContainedPath {
  if (filePath.includes('\0')) return refused()
  const rootResolved = path.resolve(root)
  const absolute = path.resolve(filePath)
  const relative = path.relative(rootResolved, absolute)
  if (relative === '' || leaves(relative)) return refused()

  const segments = relative.split(path.sep).filter((segment) => segment.length > 0)
  if (segments.some((segment) => segment === '.' || segment === '..')) return refused()

  let rootReal: string
  try {
    rootReal = realpathSync(rootResolved)
  } catch {
    return refused()
  }

  let cursor = rootReal
  for (const segment of segments) {
    const next = path.join(cursor, segment)
    let stat: ReturnType<typeof lstatSync>
    try {
      stat = lstatSync(next)
    } catch (error) {
      // The missing tail cannot be a symlink yet. The caller creates it under `cursor`, which is inside.
      if (isEnoent(error)) return { ok: true, file: absolute }
      return refused()
    }
    if (!stat.isSymbolicLink()) {
      cursor = next
      continue
    }
    let target: string
    try {
      target = realpathSync(next)
    } catch {
      return refused()
    }
    if (!isInside(rootReal, target)) return refused()
    cursor = target
  }

  return { ok: true, file: absolute }
}

export function assertInsideProject(root: string, filePath: string): string {
  const result = containProjectPath(root, filePath)
  if (!result.ok) throw new ProjectPathError(result.message)
  return result.file
}

function isSafeRelative(relativePath: string): boolean {
  if (relativePath.length === 0 || relativePath.includes('\0')) return false
  if (path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath)) return false
  const segments = relativePath.split(/[\\/]+/).filter((segment) => segment.length > 0)
  if (segments.length === 0) return false
  return segments.every((segment) => segment !== '.' && segment !== '..')
}

function leaves(relative: string): boolean {
  return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)
}

function isInside(rootReal: string, candidate: string): boolean {
  const relative = path.relative(rootReal, candidate)
  return relative === '' || !leaves(relative)
}

function refused(): ContainedPath {
  return { ok: false, message: MESSAGE }
}

function isEnoent(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}
