import { Badge } from '@/components/ui/badge'
import type { ItemType } from '@/lib/types'

export function IdPill({ id }: { id: string }) {
  return <Badge variant="id">{id}</Badge>
}

export function TypeBadge({ type }: { type: ItemType }) {
  return <Badge variant="type">{type}</Badge>
}

export function StatusTag({ tone }: { tone: 'propuesto' | 'error' }) {
  return <Badge variant={tone === 'error' ? 'error' : 'proposed'}>{tone === 'error' ? 'Con error' : 'Propuesto'}</Badge>
}
