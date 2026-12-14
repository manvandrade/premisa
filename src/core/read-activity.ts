import { execFileSync } from 'node:child_process'
import { itemsPath } from './paths'

export type ActivityEntry = {
  author: string
  at: string
  summary: string
}

const idInPath = /([A-Z]{2}-\d{3})\.md$/

export function readActivity(root: string, limit = 6): ActivityEntry[] {
  let raw: string
  try {
    raw = execFileSync(
      'git',
      ['-C', root, 'log', `-n`, String(limit), '--pretty=format:%x1e%an%x1f%aI', '--name-status', '--', itemsPath()],
      { encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] },
    )
  } catch {
    return []
  }

  return parseActivity(raw).slice(0, limit)
}

export function parseActivity(raw: string): ActivityEntry[] {
  const entries: ActivityEntry[] = []

  for (const chunk of raw.split('\x1e')) {
    const trimmed = chunk.trim()
    if (trimmed.length === 0) continue
    const [head, ...lines] = trimmed.split('\n')
    const [author, at] = (head ?? '').split('\x1f')
    if (!author || !at) continue

    const added: string[] = []
    const edited: string[] = []
    const removed: string[] = []
    for (const line of lines) {
      const match = /^([AMD])\t.*$/.exec(line.trim())
      const id = idInPath.exec(line)?.[1]
      if (!match || !id) continue
      if (match[1] === 'A') added.push(id)
      else if (match[1] === 'D') removed.push(id)
      else edited.push(id)
    }

    const parts: string[] = []
    if (added.length > 0) parts.push(`agregó ${joinIds(added)}`)
    if (edited.length > 0) parts.push(`editó ${joinIds(edited)}`)
    if (removed.length > 0) parts.push(`quitó ${joinIds(removed)}`)
    if (parts.length === 0) continue
    entries.push({ author, at, summary: `${author} ${parts.join(' y ')}` })
  }

  return entries
}

function joinIds(ids: string[]): string {
  const unique = [...new Set(ids)].sort((left, right) => left.localeCompare(right))
  if (unique.length === 1) return unique[0] ?? ''
  return `${unique.slice(0, -1).join(', ')} y ${unique[unique.length - 1]}`
}
