import { Button } from '@/components/ui/button'
import { ChevronsUpDown, FileText, LayoutGrid, Plus, Settings, SquareCheck, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { typeTitle } from '@/i18n'
import { useUi } from '@/lib/language'
import type { ItemType } from '@/lib/types'
import { PROJECT_DIR } from '../../core/paths'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']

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
  const { t, lang } = useUi()
  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto border-r border-gray-200 bg-gray-50">
      <div className="px-2.5 pt-3 pb-1">
        <ProjectMenu project={project} screen={screen} reviewCount={reviewCount} snapshot={snapshot} onNavigate={onNavigate} />
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1.5 px-2.5 pt-3">
        <NavButton icon={LayoutGrid} active={screen === 'board'} onClick={() => onNavigate('board')}>
          {t('nav.board')}
        </NavButton>
        <NavButton
          icon={SquareCheck}
          active={screen === 'review'}
          onClick={() => onNavigate('review')}
          trailing={
            reviewCount > 0 ? (
              <span className="ml-auto grid min-w-6 shrink-0 place-items-center rounded-md bg-status-proposed px-1.5 py-0.5 text-[11px] leading-4 font-normal text-status-proposed-text tabular-nums">
                {reviewCount}
              </span>
            ) : null
          }
        >
          {t('nav.review')}
        </NavButton>

        <p className="mt-4 mb-0.5 px-2.5 text-[11px] font-medium text-gray-400">{t('nav.context')}</p>
        {types.map((type) => {
          const row = progress[type]
          const active = screen === type || activeType === type
          const title = typeTitle(lang, type)
          return (
            <Button key={type} variant="surface" size="auto" className={menuItemClass(active)} onClick={() => onOpenType(type)}>
              <span className="grid w-9 shrink-0 place-items-center">
                <span
                  className={`grid h-4.5 min-w-8 place-items-center rounded-[5px] px-1 text-[10px] font-semibold tracking-[0.04em] text-gray-700 group-hover:bg-white ${
                    active ? 'bg-white shadow-[0_0_0_1px_var(--hairline)]' : 'bg-gray-200'
                  }`}
                >
                  {type}
                </span>
              </span>
              <span className="min-w-0 flex-1 truncate" title={title}>
                {title}
              </span>
              <span className="ml-auto shrink-0 text-[10px] font-normal text-gray-400 tabular-nums">
                {row.confirmed}/{row.total}
              </span>
            </Button>
          )
        })}

        <p className="mt-4 mb-0.5 px-2.5 text-[11px] font-medium text-gray-400">{t('nav.output')}</p>
        <NavButton icon={FileText} active={screen === 'generate'} onClick={() => onNavigate('generate')}>
          {t('nav.generate')}
        </NavButton>

        <div className="mt-auto border-t border-gray-200 py-2">
          <NavButton icon={Settings} active={screen === 'settings'} onClick={() => onNavigate('settings')}>
            {t('nav.settings')}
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
  const { t } = useUi()
  const [open, setOpen] = useState(false)

  const actions: { screen: ScreenName; label: string; icon: LucideIcon; badge?: number }[] = [
    { screen: 'board', label: t('nav.board'), icon: LayoutGrid },
    { screen: 'review', label: t('nav.review'), icon: SquareCheck, badge: reviewCount },
    { screen: 'add', label: t('nav.add'), icon: Plus },
    { screen: 'generate', label: t('nav.generate'), icon: FileText },
    { screen: 'settings', label: t('nav.settings'), icon: Settings },
  ]

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="auto"
          className={`w-full justify-start gap-2.5 bg-white px-2 py-1.5 text-left font-normal hover:bg-white active:scale-100 ${
            open ? 'border-gray-300' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <ProjectMark />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-semibold tracking-[-0.01em] text-gray-900" title={project}>
              {project}
            </span>
            <span className="block text-[11px] text-gray-400">premisa</span>
          </span>
          <ChevronsUpDown size={14} strokeWidth={2} className="shrink-0 text-gray-400" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-xl p-1.5">
        <DropdownMenuLabel className="flex items-center gap-2.5 px-2 py-2 font-normal">
          <ProjectMark />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-semibold text-gray-900" title={project}>
              {project}
            </span>
            <span className="block text-[11px] text-gray-400">{t('project.open')}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {snapshot?.missing ? (
          <p className="px-2 py-2 text-[13px] text-gray-500">{t('project.missing', { dir: PROJECT_DIR })}</p>
        ) : snapshot ? (
          <div className="px-2 py-1.5">
            <p className="text-[11px] font-medium text-gray-400">{t('project.inDir', { dir: PROJECT_DIR })}</p>
            <p className="mt-1 text-[13px] leading-5 text-gray-900">
              <span className="text-status-confirmed-text">{t(snapshot.confirmed === 1 ? 'project.confirmed.one' : 'project.confirmed.many', { count: snapshot.confirmed })}</span>
              <span className="text-gray-300"> · </span>
              {t('project.toReview', { count: snapshot.proposed })}
            </p>
            {snapshot.errors > 0 ? (
              <p className="text-[13px] leading-5 text-warning-text">{t(snapshot.errors === 1 ? 'project.unload.one' : 'project.unload.many', { count: snapshot.errors })}</p>
            ) : null}
            {snapshot.layers.length > 0 ? (
              <p className="mt-1.5 truncate text-[12px] text-gray-500">{snapshot.layers.join(' · ')}</p>
            ) : (
              <p className="mt-1.5 text-[12px] text-gray-400">{t('project.noLayers')}</p>
            )}
          </div>
        ) : (
          <p className="px-2 py-2 text-[13px] text-gray-500">{t('project.unloaded')}</p>
        )}
        <DropdownMenuSeparator />
        {actions.map((action) => {
          const Icon = action.icon
          return (
            <DropdownMenuItem
              key={action.screen}
              className={`cursor-pointer rounded-lg px-2 text-[13px] text-gray-900 ${screen === action.screen ? 'bg-gray-100' : ''}`}
              onSelect={() => onNavigate(action.screen)}
            >
              <Icon size={15} strokeWidth={2} className="text-gray-900" />
              <span className="min-w-0 flex-1 truncate" title={action.label}>
                {action.label}
              </span>
              {action.badge && action.badge > 0 ? (
                <span className="ml-auto grid min-w-6 shrink-0 place-items-center rounded-md bg-status-proposed px-1.5 py-0.5 text-[11px] leading-4 font-semibold text-status-proposed-text tabular-nums">
                  {action.badge}
                </span>
              ) : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ProjectMark() {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-gray-900 text-[13px] font-semibold text-white">P</span>
  )
}

function menuItemClass(active: boolean) {
  return `group flex w-full min-w-0 items-center gap-3 rounded-md px-2.5 py-2 text-left text-[13px] leading-5 text-gray-900 transition-colors hover:bg-gray-200 cursor-pointer ${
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
    <Button variant="surface" size="auto" className={menuItemClass(active)} onClick={onClick}>
      <span className="grid w-9 shrink-0 place-items-center">
        <Icon size={16} strokeWidth={2} className="text-gray-900" />
      </span>
      <span className="min-w-0 flex-1 truncate" title={typeof children === 'string' ? children : undefined}>
        {children}
      </span>
      {trailing}
    </Button>
  )
}
