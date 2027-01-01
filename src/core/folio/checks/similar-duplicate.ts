import { isLiveItem } from '../status'
import type { FolioCheck, FolioFinding } from '../types'

export const similarDuplicateCheck: FolioCheck = {
  id: 'similar-duplicate',
  scope: 'item',
  run(context) {
    const live = context.items.filter((entry) => isLiveItem(entry.item))
    const findings: FolioFinding[] = []
    for (const entry of live) {
      const other = live.find((candidate) => candidate.item.id !== entry.item.id && candidate.item.title === entry.item.title)
      if (!other) continue
      findings.push({
        checkId: 'similar-duplicate',
        level: 'warn',
        itemId: entry.item.id,
        file: entry.file,
        line: entry.lines.title ?? 1,
        messageKey: 'folio.duplicateTitle',
        params: { id: entry.item.id, other: other.item.id },
        anchor: 'item',
        actions: ['open-item', 'dismiss'],
      })
    }
    return findings
  },
}
