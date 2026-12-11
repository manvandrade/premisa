import { ChevronRight, Menu, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccountMenu } from '@/components/account-menu'
import { Sidebar, type ProjectSnapshot, type ScreenName, type TypeProgress } from '@/components/sidebar'
import type { ItemType, Reviewer } from '@/lib/types'

export function Shell({
  project,
  screen,
  crumb,
  activeType,
  progress,
  reviewCount,
  snapshot,
  reviewer,
  query,
  onQuery,
  onNavigate,
  onOpenType,
  children,
}: {
  project: string
  screen: ScreenName
  crumb: string
  activeType: ItemType | null
  progress: TypeProgress
  reviewCount: number
  snapshot: ProjectSnapshot | null
  reviewer: Reviewer | null
  query: string
  onQuery: (query: string) => void
  onNavigate: (screen: ScreenName) => void
  onOpenType: (type: ItemType) => void
  children: ReactNode
}) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [navOpen, setNavOpen] = useState(false)

  useEffect(() => {
    if (!navOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false)
    }
    const desktop = window.matchMedia('(min-width: 1024px)')
    const onResize = () => {
      if (desktop.matches) setNavOpen(false)
    }
    window.addEventListener('keydown', onKey)
    desktop.addEventListener('change', onResize)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      desktop.removeEventListener('change', onResize)
      document.body.style.overflow = ''
    }
  }, [navOpen])

  const sidebar = (
    <Sidebar
      project={project}
      screen={screen}
      activeType={activeType}
      reviewCount={reviewCount}
      snapshot={snapshot}
      progress={progress}
      onNavigate={(next) => {
        setNavOpen(false)
        onNavigate(next)
      }}
      onOpenType={(type) => {
        setNavOpen(false)
        onOpenType(type)
      }}
    />
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <div className="hidden w-[264px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar}</div>
      {navOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navegación">
          <button type="button" className="absolute inset-0 cursor-default bg-black/30" aria-label="Cerrar navegación" onClick={() => setNavOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(288px,85vw)] shadow-xl">
            {sidebar}
            <button
              type="button"
              className="absolute top-3 -right-12 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-gray-900 shadow-md"
              aria-label="Cerrar navegación"
              onClick={() => setNavOpen(false)}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-white px-4 py-3 md:px-6">
          <button
            type="button"
            className="-ml-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-gray-900 hover:bg-gray-100 lg:hidden"
            aria-label="Abrir navegación"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm sm:flex-none">
            <span className="hidden truncate text-muted sm:inline">{project}</span>
            <ChevronRight size={14} className="hidden shrink-0 text-gray-300 sm:inline" />
            <span className="truncate font-medium">{crumb}</span>
          </div>
          <div className="order-last flex basis-full items-center gap-2 sm:order-none sm:ml-auto sm:basis-auto">
            <label className="relative block min-w-0 flex-1 sm:flex-none">
              <span className="sr-only">Buscar reglas, IDs</span>
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                ref={searchRef}
                value={query}
                placeholder="Buscar reglas, IDs..."
                className="h-9 w-full rounded-lg border border-border bg-white pr-3 pl-9 text-sm outline-none placeholder:text-gray-400 focus:border-foreground sm:w-64 sm:pr-12"
                onChange={(event) => onQuery(event.target.value)}
              />
              <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 items-center gap-1 pointer-fine:sm:flex rounded border border-border bg-gray-50 px-1.5 py-0.5 text-[10px] text-muted">
                <span className="font-mono text-[12px]">⌘</span> K
              </kbd>
            </label>
          </div>
          <AccountMenu
            reviewer={reviewer}
            loaded={snapshot !== null}
            onNavigate={onNavigate}
            onSearch={() => searchRef.current?.focus()}
          />
        </header>
        <main className="min-w-0 flex-1 bg-gray-50 px-4 py-5 md:px-6">{children}</main>
      </div>
    </div>
  )
}
