import { globSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { isLiveItem } from '../status'
import type { FolioCheck, FolioFinding } from '../types'

const SKIP = new Set(['node_modules', '.git'])

export const scopeGlobCheck: FolioCheck = {
  id: 'scope-glob',
  scope: 'project',
  run(context) {
    const findings: FolioFinding[] = []
    for (const entry of context.items) {
      if (!isLiveItem(entry.item) || !Array.isArray(entry.item.scope)) continue
      for (const [index, glob] of entry.item.scope.entries()) {
        if (globMatches(context.root, glob)) continue
        const suggestion = similarFolder(context.root, glob)
        if (!suggestion) continue
        findings.push({
          checkId: 'scope-glob',
          level: 'warn',
          itemId: entry.item.id,
          file: entry.file,
          line: entry.lines[`scope.${index}`] ?? entry.lines.scope ?? 1,
          messageKey: 'folio.globTypo',
          params: { id: entry.item.id, glob, suggestion },
          anchor: 'item',
          actions: ['open-item', 'dismiss'],
        })
      }
    }
    return findings
  },
}

function globMatches(root: string, glob: string): boolean {
  try {
    const matches = globSync(glob, {
      cwd: root,
      exclude: (filePath) => filePath.split(/[\\/]/).some((part) => SKIP.has(part)),
    })
    return matches.length > 0
  } catch {
    return false
  }
}

/** First missing literal segment, compared with folders at that same level. */
export function similarFolder(root: string, glob: string): string | undefined {
  const segments = glob.split(/[\\/]/).filter((part) => part.length > 0 && part !== '.')
  let current = root
  const walked: string[] = []

  for (const segment of segments) {
    if (isWildcard(segment)) break
    const folders = listFolders(current)
    const exact = folders.find((name) => name === segment)
    if (exact) {
      walked.push(exact)
      current = path.join(current, exact)
      continue
    }
    const suggestion = closestFolder(segment, folders)
    if (!suggestion) return undefined
    return [...walked, suggestion].join('/')
  }

  return undefined
}

function isWildcard(segment: string): boolean {
  return segment.includes('*') || segment.includes('?') || segment.includes('[') || segment.includes('{')
}

function listFolders(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !SKIP.has(entry.name))
      .map((entry) => entry.name)
  } catch {
    try {
      return statSync(dir).isDirectory() ? [] : []
    } catch {
      return []
    }
  }
}

function closestFolder(segment: string, folders: readonly string[]): string | undefined {
  const needle = segment.toLowerCase()
  const insensitive = folders.find((name) => name.toLowerCase() === needle)
  if (insensitive) return insensitive

  let best: { name: string; distance: number } | undefined
  for (const name of folders) {
    const distance = editDistance(needle, name.toLowerCase())
    if (distance > 2) continue
    if (!best || distance < best.distance || (distance === best.distance && name.localeCompare(best.name) < 0)) {
      best = { name, distance }
    }
  }
  return best?.name
}

export function editDistance(left: string, right: string): number {
  const rows = left.length + 1
  const cols = right.length + 1
  const grid = Array.from({ length: rows }, () => Array<number>(cols).fill(0))
  for (let i = 0; i < rows; i += 1) grid[i]![0] = i
  for (let j = 0; j < cols; j += 1) grid[0]![j] = j
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      grid[i]![j] = Math.min(grid[i - 1]![j]! + 1, grid[i]![j - 1]! + 1, grid[i - 1]![j - 1]! + cost)
    }
  }
  return grid[left.length]![right.length]!
}
