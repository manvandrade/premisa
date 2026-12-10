import type { ItemStatus, ItemType } from '@/lib/types'

export const typeMeta: Record<ItemType, { short: string; label: string; color: string }> = {
  BR: { short: 'Negocio', label: 'Reglas de negocio', color: '#3662e3' },
  AR: { short: 'Arquitectura', label: 'Arquitectura', color: '#0f766e' },
  DT: { short: 'Estructura', label: 'Estructuras de datos', color: '#4a5567' },
  HR: { short: 'Calidad', label: 'Reglas de calidad', color: '#d9622b' },
}

export function TypeDot({ type }: { type: ItemType }) {
  return <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: typeMeta[type].color }} />
}

export function TypePill({ type }: { type: ItemType }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-2 py-0.5 text-xs font-medium">
      <TypeDot type={type} />
      {typeMeta[type].short}
    </span>
  )
}

export const shellCard = 'rounded-2xl border border-border bg-card p-4 shadow-none'
export const insetCard = 'rounded-xl border border-[#e1e1de] bg-white'

export function StatusPill({ status, variant = 'soft' }: { status: ItemStatus; variant?: 'soft' | 'outline' }) {
  const review = status === 'propuesto'
  const label = review ? 'Por revisar' : 'Confirmado'
  if (variant === 'outline') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e4e4e4] bg-white py-1 pr-3 pl-2.5 text-[13px] text-[#1a1a1a]">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: review ? '#d97706' : '#16a34a' }} />
        {label}
      </span>
    )
  }
  return (
    <span
      className={
        review
          ? 'inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-800'
          : 'inline-flex items-center gap-1.5 rounded-full bg-lime-50 px-2 py-0.5 text-xs font-medium text-lime-900'
      }
    >
      <span className={review ? 'size-1.5 rounded-full bg-orange-500' : 'size-1.5 rounded-full bg-lime-600'} />
      {label}
    </span>
  )
}
