import { Check } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { ItemType } from '@/lib/types'

export function IdPill({ id, className }: { id: string; className?: string }) {
  return <Badge variant="id" className={className}>{id}</Badge>
}

export function TypeBadge({ type }: { type: ItemType }) {
  return <Badge variant="type">{type}</Badge>
}

export function StatusTag({ tone }: { tone: 'propuesto' | 'error' | 'confirmado' }) {
  if (tone === 'confirmado') {
    return (
      <Badge variant="confirmed">
        <Check strokeWidth={2.5} aria-hidden="true" />
        Confirmado
      </Badge>
    )
  }
  return <Badge variant={tone === 'error' ? 'error' : 'proposed'}>{tone === 'error' ? 'Con error' : 'Propuesto'}</Badge>
}
