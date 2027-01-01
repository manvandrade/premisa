import { runCheck } from '../check'
import { loadContext } from '../load-context'
import { defaultFolioRegistry } from './checks'
import type { FolioFinding, FolioRegistry } from './types'

const LEVEL_RANK = { error: 0, warn: 1, info: 2 } as const

export function runFolio(root: string, registry: FolioRegistry = defaultFolioRegistry): { findings: FolioFinding[] } {
  const loaded = loadContext(root)
  const check = runCheck(root)
  const context = { root, items: loaded.items, errors: loaded.errors, issues: check.issues }
  const findings = registry.checks.flatMap((entry) => entry.run(context))
  findings.sort(compareFindings)
  return { findings }
}

function compareFindings(left: FolioFinding, right: FolioFinding): number {
  return (
    LEVEL_RANK[left.level] - LEVEL_RANK[right.level] ||
    (left.itemId ?? '').localeCompare(right.itemId ?? '') ||
    left.checkId.localeCompare(right.checkId) ||
    left.file.localeCompare(right.file) ||
    (left.line ?? 0) - (right.line ?? 0)
  )
}
