import { Database, FileOutput, LayoutDashboard, Plus, Scale, Settings, ShieldCheck, Waypoints } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Summary } from '@/lib/types'

const contextNav = [
  { type: 'BR', label: 'Reglas de negocio', icon: Scale },
  { type: 'AR', label: 'Arquitectura', icon: Waypoints },
  { type: 'DT', label: 'Estructuras de datos', icon: Database },
  { type: 'HR', label: 'Reglas de calidad', icon: ShieldCheck },
] as const

export function Sidebar({
  summary,
  screen,
  onNavigate,
}: {
  summary: Summary | null
  screen: 'board' | 'add'
  onNavigate: (screen: 'board' | 'add') => void
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-sidebar md:w-64 md:border-r md:border-b-0">
      <div className="px-4 py-5">
        <p className="text-sm font-semibold tracking-tight">premisa</p>
        <p className="text-xs text-muted">Menú principal</p>
      </div>
      <nav className="flex flex-1 flex-col gap-1 px-3 pb-6" aria-label="Secciones">
        <NavItem icon={<LayoutDashboard size={16} />} active={screen === 'board'} onSelect={() => onNavigate('board')}>
          Tablero
        </NavItem>
        <NavItem icon={<Plus size={16} />} active={screen === 'add'} onSelect={() => onNavigate('add')}>
          Agregar contexto
        </NavItem>
        <p className="mt-4 px-2 text-[11px] font-medium tracking-wide text-muted uppercase">Contexto</p>
        {contextNav.map((item) => (
          <NavItem key={item.type} icon={<item.icon size={16} />} count={summary?.byType[item.type]}>
            {item.label}
          </NavItem>
        ))}
        <p className="mt-4 px-2 text-[11px] font-medium tracking-wide text-muted uppercase">Salida</p>
        <NavItem icon={<FileOutput size={16} />}>Generar archivos</NavItem>
        <p className="mt-4 px-2 text-[11px] font-medium tracking-wide text-muted uppercase">Configuración</p>
        <NavItem icon={<Settings size={16} />}>Ajustes</NavItem>
      </nav>
    </aside>
  )
}

function NavItem({
  icon,
  children,
  count,
  active = false,
  onSelect,
}: {
  icon: ReactNode
  children: string
  count?: number
  active?: boolean
  onSelect?: () => void
}) {
  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'page' : undefined}
        className={
          active
            ? 'flex w-full items-center gap-2 rounded-lg bg-white px-2 py-2 text-left text-sm text-foreground shadow-sm'
            : 'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-foreground hover:bg-white/70'
        }
      >
        {icon}
        <span className="flex-1">{children}</span>
      </button>
    )
  }

  return (
    <div
      className="flex cursor-not-allowed items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted opacity-50 hover:bg-transparent hover:opacity-50"
      aria-disabled="true"
      tabIndex={-1}
      title="Disponible en un próximo bloque"
    >
      {icon}
      <span className="flex-1">{children}</span>
      {count !== undefined ? <span className="text-xs tabular-nums">{count}</span> : null}
    </div>
  )
}
