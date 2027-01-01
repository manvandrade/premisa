import { readFileSync } from 'node:fs'
import path from 'node:path'
import { isLiveItem } from '../status'
import type { FolioCheck, FolioFinding } from '../types'

const RUN_COMMAND = /^(npm|pnpm|yarn)\s+run\s+(\S+)/

export const hrScriptCheck: FolioCheck = {
  id: 'hr-script',
  scope: 'project',
  run(context) {
    const scripts = readScripts(context.root)
    if (!scripts) return []

    const findings: FolioFinding[] = []
    for (const entry of context.items) {
      if (entry.item.type !== 'HR' || !isLiveItem(entry.item)) continue
      const match = RUN_COMMAND.exec(entry.item.command.trim())
      const script = match?.[2]
      if (!script || scripts.has(script)) continue
      findings.push({
        checkId: 'hr-script',
        level: 'warn',
        itemId: entry.item.id,
        file: entry.file,
        line: entry.lines.command ?? 1,
        messageKey: 'folio.missingScript',
        params: { id: entry.item.id, command: entry.item.command, script },
        anchor: 'item',
        actions: ['open-item', 'dismiss'],
      })
    }
    return findings
  },
}

function readScripts(root: string): Set<string> | undefined {
  try {
    const raw = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts?: unknown }
    if (!raw.scripts || typeof raw.scripts !== 'object' || Array.isArray(raw.scripts)) return new Set()
    return new Set(Object.keys(raw.scripts as Record<string, unknown>))
  } catch {
    return undefined
  }
}
