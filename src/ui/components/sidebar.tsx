import { ChevronsUpDown, FileText, LayoutGrid, Plus, Settings, SquareCheck, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ItemType } from '@/lib/types'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']

const typeTitle: Record<ItemType, ReactNode> = {
  BR: 'Reglas de negocio',
  AR: 'Arquitectura',
  DT: 'Estructuras de datos',
  HR: 'Reglas de calidad',
}

export type TypeProgress = Record<ItemType, { confirmed: number; total: number }>

export type ScreenName = 'board' | 'add' | 'review' | 'generate' | 'settings' | 'item' | ItemType

export type ProjectSnapshot = {
  confirmed: number
  proposed: number
  errors: number
  layers: string[]
  missing: boolean
}

export function Sidebar({
  project,
  screen,
  activeType,
  reviewCount,
  progress,
  snapshot,
  onNavigate,
  onOpenType,
}: {
  project: string
  screen: ScreenName
  activeType: ItemType | null
  reviewCount: number
  progress: TypeProgress
  snapshot: ProjectSnapshot | null
  onNavigate: (screen: ScreenName) => void
  onOpenType: (type: ItemType) => void
}) {
  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto border-r border-gray-200 bg-gray-50">
      <div className="px-2.5 pt-3 pb-1">
        <ProjectMenu project={project} screen={screen} reviewCount={reviewCount} snapshot={snapshot} onNavigate={onNavigate} />
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 px-2.5 pt-3">
        <NavButton icon={LayoutGrid} active={screen === 'board'} onClick={() => onNavigate('board')}>
          Tablero
        </NavButton>
        <NavButton
          icon={SquareCheck}
          active={screen === 'review'}
          onClick={() => onNavigate('review')}
          trailing={
            reviewCount > 0 ? (
              <span className="grid size-5 place-items-center rounded-full bg-[#f6e6a4] text-[10px] leading-none font-semibold text-gray-900">
                {reviewCount}
              </span>
            ) : null
          }
        >
          Revisión
        </NavButton>

        <p className="mt-4 mb-0.5 px-2.5 text-[11px] font-medium text-gray-400">Contexto</p>
        {types.map((type) => {
          const row = progress[type]
          const active = screen === type || activeType === type
          return (
            <button key={type} type="button" className={menuItemClass(active)} onClick={() => onOpenType(type)}>
              <span className="grid w-7 shrink-0 place-items-center">
                <span
                  className={`grid h-4.5 min-w-7 place-items-center rounded-[5px] px-1 text-[10px] font-semibold tracking-[0.04em] text-gray-700 group-hover:bg-white ${
                    active ? 'bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.04)]' : 'bg-gray-200'
                  }`}
                >
                  {type}
                </span>
              </span>
              <span className="min-w-0 flex-1">{typeTitle[type]}</span>
              <span className="shrink-0 text-[10px] font-normal text-gray-400 tabular-nums">
                {row.confirmed}/{row.total}
              </span>
            </button>
          )
        })}

        <p className="mt-4 mb-0.5 px-2.5 text-[11px] font-medium text-gray-400">Salida</p>
        <NavButton icon={FileText} active={screen === 'generate'} onClick={() => onNavigate('generate')}>
          Generar archivos
        </NavButton>

        <div className="mt-auto border-t border-gray-200 py-2">
          <NavButton icon={Settings} active={screen === 'settings'} onClick={() => onNavigate('settings')}>
            Ajustes
          </NavButton>
        </div>
      </nav>
    </aside>
  )
}

function ProjectMenu({
  project,
  screen,
  reviewCount,
  snapshot,
  onNavigate,
}: {
  project: string
  screen: ScreenName
  reviewCount: number
  snapshot: ProjectSnapshot | null
  onNavigate: (screen: ScreenName) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function go(next: ScreenName) {
    setOpen(false)
    onNavigate(next)
  }

  const actions: { screen: ScreenName; label: string; icon: LucideIcon; badge?: number }[] = [
    { screen: 'board', label: 'Tablero', icon: LayoutGrid },
    { screen: 'review', label: 'Revisión', icon: SquareCheck, badge: reviewCount },
    { screen: 'add', label: 'Agregar contexto', icon: Plus },
    { screen: 'generate', label: 'Generar archivos', icon: FileText },
    { screen: 'settings', label: 'Ajustes', icon: Settings },
  ]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border bg-white px-2 py-1.5 text-left transition-colors ${
          open ? 'border-gray-300' : 'border-gray-200 hover:border-gray-300'
        }`}
        aria-expanded={open}
        aria-controls="project-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <ProjectMark />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold tracking-[-0.01em] text-gray-900">{project}</span>
          <span className="block text-[11px] text-gray-400">premisa</span>
        </span>
        <ChevronsUpDown size={14} strokeWidth={2} className="shrink-0 text-gray-400" />
      </button>
      {open ? (
        <div
          id="project-menu"
          role="dialog"
          aria-label={project}
          className="absolute top-[calc(100%+6px)] right-0 left-0 z-30 rounded-xl border border-gray-200 bg-white p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
        >
          <div className="flex items-center gap-2.5 px-2 py-2">
            <ProjectMark />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-gray-900">{project}</span>
              <span className="block text-[11px] text-gray-400">Proyecto abierto</span>
            </span>
          </div>
          <div className="mx-1.5 my-1 border-t border-gray-100" />
          {snapshot?.missing ? (
            <p className="px-2 py-2 text-[13px] text-gray-500">Este proyecto todavía no tiene .context</p>
          ) : snapshot ? (
            <div className="px-2 py-1.5">
              <p className="text-[11px] font-medium text-gray-400">En .context</p>
              <p className="mt-1 text-[13px] leading-5 text-gray-900">
                {countLabel(snapshot.confirmed, 'confirmado', 'confirmados')}
                <span className="text-gray-300"> · </span>
                {snapshot.proposed} por revisar
              </p>
              {snapshot.errors > 0 ? (
                <p className="text-[13px] leading-5 text-[#8a5a12]">{countLabel(snapshot.errors, 'archivo no carga', 'archivos no cargan')}</p>
              ) : null}
              {snapshot.layers.length > 0 ? (
                <p className="mt-1.5 truncate text-[12px] text-gray-500">{snapshot.layers.join(' · ')}</p>
              ) : (
                <p className="mt-1.5 text-[12px] text-gray-400">Sin capas en la configuración.</p>
              )}
            </div>
          ) : (
            <p className="px-2 py-2 text-[13px] text-gray-500">El contexto todavía no está cargado.</p>
          )}
          <div className="mx-1.5 my-1 border-t border-gray-100" />
          <div className="flex flex-col gap-1">
            {actions.map((action) => {
              const Icon = action.icon
              const active = screen === action.screen
              return (
                <button
                  key={action.screen}
                  type="button"
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-gray-900 hover:bg-gray-200 ${
                    active ? 'bg-gray-100' : ''
                  }`}
                  onClick={() => go(action.screen)}
                >
                  <Icon size={15} strokeWidth={2} className="shrink-0 text-gray-900" />
                  <span className="min-w-0 flex-1">{action.label}</span>
                  {action.badge && action.badge > 0 ? (
                    <span className="grid size-5 place-items-center rounded-full bg-[#f6e6a4] text-[11px] leading-none font-semibold text-gray-900">
                      {action.badge}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ProjectMark() {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-gray-900 text-[13px] font-semibold text-white">P</span>
  )
}

function countLabel(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

function menuItemClass(active: boolean) {
  return `group flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] leading-5 text-gray-900 transition-colors hover:bg-gray-200 cursor-pointer ${
    active ? 'bg-gray-200' : 'font-normal'
  }`
}

function NavButton({
  icon: Icon,
  active,
  onClick,
  trailing,
  children,
}: {
  icon: LucideIcon
  active: boolean
  onClick: () => void
  trailing?: ReactNode
  children: ReactNode
}) {
  return (
    <button type="button" className={menuItemClass(active)} onClick={onClick}>
      <span className="grid w-7 shrink-0 place-items-center">
        <Icon size={16} strokeWidth={2} className="text-gray-900" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {trailing}
    </button>
  )
}
