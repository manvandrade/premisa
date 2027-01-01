import { ChevronRight, Menu, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccountMenu } from '@/components/account-menu'
import type { FolioFinding } from '@/lib/types'
import { Sidebar, type ProjectSnapshot, type ScreenName, type TypeProgress } from '@/components/sidebar'
import { useUi } from '@/lib/language'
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
  onFolio,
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
  findings?: FolioFinding[]
  onFolio?: () => void
  children: ReactNode
}) {
  const { t } = useUi()
  const searchRef = useRef<HTMLInputElement>(null)
  const [navOpen, setNavOpen] = useState(false)

  // The sheet is only for narrow screens: close it if the window grows to desktop width.
  useEffect(() => {
    if (!navOpen) return
    const desktop = window.matchMedia('(min-width: 1024px)')
    const onResize = () => {
      if (desktop.matches) setNavOpen(false)
    }
    desktop.addEventListener('change', onResize)
    return () => desktop.removeEventListener('change', onResize)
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
      <div className="hidden w-72 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar}</div>
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" showCloseButton={false} aria-describedby={undefined} className="w-[min(288px,85vw)] gap-0 border-r-0 p-0 lg:hidden">
          <SheetTitle className="sr-only">{t('nav.label')}</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-4 py-3 md:px-6">
          <Button variant="ghost" size="icon" className="-ml-1.5 lg:hidden" aria-label={t('nav.open')} aria-expanded={navOpen} onClick={() => setNavOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm sm:flex-none">
            <span className="hidden truncate text-muted-foreground sm:inline" title={project}>
              {project}
            </span>
            <ChevronRight size={14} className="hidden shrink-0 text-gray-300 sm:inline" />
            <span className="truncate font-medium" title={crumb}>
              {crumb}
            </span>
          </div>
          <div className="order-last flex min-w-0 basis-full items-center gap-2 sm:order-none sm:ml-auto sm:basis-auto">
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={query}
                aria-label={t('nav.search')}
                placeholder={t('nav.searchPlaceholder')}
                className="w-full bg-white pr-3 pl-9 sm:w-64 sm:pr-12"
                onChange={(event) => onQuery(event.target.value)}
              />
              <Kbd className="absolute top-1/2 right-2 hidden -translate-y-1/2 border border-border bg-gray-50 pointer-fine:sm:inline-flex">⌘K</Kbd>
            </div>
          </div>
          <div className={onFolio ? 'mr-[calc(var(--folio-size)+var(--space-2))]' : undefined}>
            <AccountMenu
              reviewer={reviewer}
              loaded={snapshot !== null}
              onNavigate={onNavigate}
              onSearch={() => searchRef.current?.focus()}
            />
          </div>
          {onFolio ? <div className="folio-home-anchor" data-folio-anchor="home" aria-hidden="true" /> : null}
        </header>
        <main className="min-w-0 flex-1 bg-background px-4 py-5 md:px-6">{children}</main>
      </div>
    </div>
  )
}
