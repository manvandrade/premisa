import { t, type SupportedLanguage } from '../i18n'
import { presentIssueMessage } from '../present-issue'
import type { FolioFinding, PresentedFolioFinding } from './types'

export function presentFolioFinding(finding: FolioFinding, lang: SupportedLanguage): PresentedFolioFinding {
  const message =
    finding.messageKey === 'folio.format'
      ? presentIssueMessage(String(finding.params.message ?? ''), lang)
      : t(lang, finding.messageKey, finding.params)
  return { ...finding, message }
}

export function formatFolioFinding(finding: FolioFinding, lang: SupportedLanguage): string {
  const presented = presentFolioFinding(finding, lang)
  return `${presented.file}:${presented.line ?? 1}: ${presented.checkId}: ${presented.message}`
}
