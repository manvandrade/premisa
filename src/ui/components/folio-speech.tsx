import { Button } from '@/components/ui/button'
import { useFolio } from '@/lib/folio-provider'
import { useUi } from '@/lib/language'
import type { FolioActionId, FolioFinding } from '@/lib/types'
import { useState } from 'react'

export function findingKey(finding: FolioFinding): string {
  return `${finding.checkId}:${finding.itemId ?? ''}:${finding.file}:${finding.line ?? ''}:${finding.message}`
}

export function FolioSpeech({
  findings,
  itemId,
  onAction,
}: {
  findings: FolioFinding[]
  itemId: string
  onAction: (action: FolioActionId, finding: FolioFinding) => void
}) {
  const { t } = useUi()
  const folio = useFolio()
  const [index, setIndex] = useState(0)
  if (findings.length === 0) return null
  const current = findings[Math.min(index, findings.length - 1)]!
  const actions = cardActions(current, itemId)
  const speaking = folio.state.mode === 'speaking' || folio.state.mode === 'underlining'

  return (
    <div
      data-folio-speech-row=""
      className={`mt-4 flex items-start gap-3 rounded-lg border border-border bg-surface-subtle px-4 py-3 ${speaking ? 'folio-speech-active' : ''}`}
    >
      <div className="folio-speech-lane-box">
        <div className="folio-speech-anchor" data-folio-anchor="card" aria-hidden="true" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          Folio
          <span className="finding-dot" aria-hidden="true" />
          {findings.length > 1 ? (
            <button
              type="button"
              className="ml-auto text-xs font-normal text-muted-foreground"
              onClick={() => setIndex((value) => (value + 1) % findings.length)}
            >
              {t('folio.position', { position: Math.min(index, findings.length - 1) + 1, total: findings.length })}
            </button>
          ) : null}
        </p>
        <p className="text-base leading-[1.45] text-foreground" aria-live="polite">
          {cardMessage(current, t)}
        </p>
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button key={action} variant="outline" size="sm" onClick={() => onAction(action, current)}>
              {t(actionLabel(action))}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}

function cardActions(finding: FolioFinding, itemId: string): FolioActionId[] {
  const actions: FolioActionId[] = []
  if (finding.itemId && finding.itemId !== itemId && finding.actions.includes('open-item')) actions.push('open-item')
  if (finding.anchor === 'source-line') actions.push('open-source-line')
  if (finding.actions.includes('mark-superseded')) actions.push('mark-superseded')
  actions.push('dismiss')
  return actions
}

function cardMessage(finding: FolioFinding, t: ReturnType<typeof useUi>['t']): string {
  if (finding.messageKey === 'folio.missingScript') return t('folio.card.missingScript', finding.params)
  if (finding.messageKey === 'folio.globTypo') return t('folio.card.globTypo', finding.params)
  if (finding.messageKey === 'folio.duplicateTitle') return t('folio.card.duplicateTitle', finding.params)
  if (finding.messageKey === 'folio.missingRef') return t('folio.card.missingRef', finding.params)
  return finding.message
}

function actionLabel(action: FolioActionId): 'folio.action.openItem' | 'folio.action.openSource' | 'folio.action.markSuperseded' | 'folio.action.dismiss' {
  if (action === 'open-source-line') return 'folio.action.openSource'
  if (action === 'mark-superseded') return 'folio.action.markSuperseded'
  if (action === 'dismiss') return 'folio.action.dismiss'
  return 'folio.action.openItem'
}
