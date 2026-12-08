import { randomBytes } from 'node:crypto'
import { mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const INITIAL_CONFIG = 'layers: []\n'

export type InitContextResult = { ok: true; warnings: string[] } | { ok: false; message: string }

export function initContext(root: string): InitContextResult {
  const resolved = path.resolve(root)
  if (!isDirectory(resolved)) return { ok: false, message: `Directory not found: ${resolved}` }

  const contextDir = path.join(resolved, '.context')
  if (exists(contextDir)) return { ok: false, message: `.context already exists at ${contextDir}` }

  const warnings: string[] = []
  if (isDirectory(path.join(resolved, '.specify'))) warnings.push('Found .specify/; nothing was imported')
  if (isFile(path.join(resolved, 'AGENTS.md'))) warnings.push('Found AGENTS.md; nothing was imported')

  const tmp = path.join(resolved, `.context.tmp-${randomBytes(4).toString('hex')}`)
  try {
    mkdirSync(path.join(tmp, 'items'), { recursive: true })
    mkdirSync(path.join(tmp, 'sources'), { recursive: true })
    writeFileSync(path.join(tmp, 'config.yml'), INITIAL_CONFIG)
    renameSync(tmp, contextDir)
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true })
    const message = error instanceof Error ? error.message : 'Could not create .context'
    return { ok: false, message }
  }

  return { ok: true, warnings }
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
