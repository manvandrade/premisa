import { itemIdFromFile } from '../status'
import type { FolioCheck, FolioFinding } from '../types'

const FORMAT_CODES = new Set(['invalid', 'duplicate-id', 'missing-source', 'source-line', 'missing-context'])

export const formatCheck: FolioCheck = {
  id: 'format',
  scope: 'project',
  run(context) {
    const findings: FolioFinding[] = []
    for (const issue of context.issues) {
      if (!FORMAT_CODES.has(issue.code)) continue
      const itemId = itemIdFromFile(issue.file)
      findings.push({
        checkId: 'format',
        level: 'error',
        ...(itemId ? { itemId } : {}),
        file: issue.file,
        line: issue.line,
        messageKey: 'folio.format',
        params: { message: issue.message },
        anchor: issue.code === 'missing-source' || issue.code === 'source-line' ? 'source-line' : 'item',
        actions: issue.code === 'missing-source' || issue.code === 'source-line' ? ['open-source-line', 'dismiss'] : ['open-item', 'dismiss'],
      })
    }
    return findings
  },
}
