import { randomBytes } from 'node:crypto'
import { mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { stringify } from 'yaml'
import { sortByDestination } from './destinations'
import { CONTEXT_GITIGNORE } from './migrations'
import { PROJECT_DIR, projectDir } from './paths'

const INITIAL_CONFIG = 'format_version: 1\nlayers: []\n'

export type InitContextResult = { ok: true; warnings: string[] } | { ok: false; message: string }

export type InitContextOptions = {
  /** Destinations the user chose; written to config.yml. Omitted: Generar asks later. */
  destinations?: Record<string, boolean>
}

export function initContext(root: string, options: InitContextOptions = {}): InitContextResult {
  const resolved = path.resolve(root)
  if (!isDirectory(resolved)) return { ok: false, message: `Directory not found: ${resolved}` }

  const contextDir = projectDir(resolved)
  if (exists(contextDir)) return { ok: false, message: `${PROJECT_DIR} already exists at ${contextDir}` }

  const warnings: string[] = []
  if (isDirectory(path.join(resolved, '.specify'))) warnings.push('Found .specify/; nothing was imported')
  if (isFile(path.join(resolved, 'AGENTS.md'))) warnings.push('Found AGENTS.md; nothing was imported')

  const tmp = path.join(resolved, `${PROJECT_DIR}.tmp-${randomBytes(4).toString('hex')}`)
  try {
    mkdirSync(path.join(tmp, 'items'), { recursive: true })
    mkdirSync(path.join(tmp, 'sources'), { recursive: true })
    writeFileSync(path.join(tmp, 'config.yml'), initialConfig(options.destinations))
    writeFileSync(path.join(tmp, '.gitignore'), CONTEXT_GITIGNORE)
    renameSync(tmp, contextDir)
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true })
    const message = error instanceof Error ? error.message : `Could not create ${PROJECT_DIR}`
    return { ok: false, message }
  }

  return { ok: true, warnings }
}

function initialConfig(destinations: Record<string, boolean> | undefined): string {
  if (!destinations) return INITIAL_CONFIG
  const ordered = Object.fromEntries(sortByDestination(Object.entries(destinations), ([name]) => name))
  return INITIAL_CONFIG + stringify({ destinations: ordered })
}

function exists(filePath: string): boolean {
  try {
    statSync(filePath)
    return true
  } catch {
    return false
  }
}

function isDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory()
  } catch {
    return false
  }
}

function isFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile()
  } catch {
    return false
  }
}
