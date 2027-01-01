import { Check } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { itemSeverity } from '../../core/severity'
import { severityLabelFor } from '@/i18n'
import { useUi } from '@/lib/language'
import type { ItemType, Severity } from '@/lib/types'

export function IdPill({ id, className }: { id: string; className?: string }) {
  return <Badge variant="id" className={className}>{id}</Badge>
}

const TYPE_VARIANT = { BR: 'br', AR: 'ar', DT: 'dt', HR: 'hr' } as const

export function TypeBadge({ type }: { type: ItemType }) {
  return <Badge variant={TYPE_VARIANT[type]}>{type}</Badge>
}

/** Required / Recommended. An item without severity reads as Recommended. */
export function SeverityTag({ severity }: { severity?: Severity }) {
  const { lang } = useUi()
  const value = itemSeverity({ severity })
  return <Badge variant={value}>{severityLabelFor(value, lang)}</Badge>
}

export function StatusTag({ tone }: { tone: 'propuesto' | 'error' | 'confirmado' }) {
  const { t } = useUi()
  if (tone === 'confirmado') {
    return (
      <Badge variant="confirmed">
        <Check strokeWidth={2.5} aria-hidden="true" />
        {t('status.confirmed')}
      </Badge>
    )
  }
  return <Badge variant={tone === 'error' ? 'error' : 'proposed'}>{tone === 'error' ? t('status.error') : t('status.proposed')}</Badge>
}

/** Discrete mark that a confirmed item was replaced and is no longer exported. */
export function SupersededBadge({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  const { t } = useUi()
  return (
    <Button
      variant="ghost"
      size="auto"
      className="h-auto px-1.5 py-0.5 text-xs font-medium text-gray-500 hover:text-gray-900"
      onClick={(event) => {
        event.stopPropagation()
        onOpen(id)
      }}
    >
      {t('status.supersededBy', { id })}
    </Button>
  )
}
