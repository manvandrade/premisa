import { itemIdFromFile, isLiveItem } from '../status'
import type { FolioCheck, FolioFinding } from '../types'

const ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/

export const referencesCheck: FolioCheck = {
  id: 'references',
  scope: 'item',
  run(context) {
    const findings: FolioFinding[] = []
    const known = new Set(context.items.map((entry) => entry.item.id))

    for (const issue of context.issues) {
      if (issue.code !== 'broken-ref') continue
      const itemId = itemIdFromFile(issue.file)
      const missing = /^Reference (\S+) does not exist$/.exec(issue.message)
      findings.push({
        checkId: 'references',
        level: 'error',
        ...(itemId ? { itemId } : {}),
        file: issue.file,
        line: issue.line,
        messageKey: missing ? 'folio.missingRef' : 'folio.format',
        params: missing ? { id: itemId ?? '', ref: missing[1] ?? '' } : { message: issue.message },
        anchor: 'item',
        actions: ['open-item', 'dismiss'],
      })
    }

    for (const entry of context.items) {
      if (!isLiveItem(entry.item) || entry.item.type !== 'BR') continue
      for (const [index, value] of (entry.item.applies_to ?? []).entries()) {
        if (!ID_PATTERN.test(value) || known.has(value)) continue
        findings.push({
          checkId: 'references',
          level: 'warn',
          itemId: entry.item.id,
          file: entry.file,
          line: entry.lines[`applies_to.${index}`] ?? entry.lines.applies_to ?? 1,
          messageKey: 'folio.missingRef',
          params: { id: entry.item.id, ref: value },
          anchor: 'item',
          actions: ['open-item', 'dismiss'],
        })
      }
    }

    return findings
  },
}
