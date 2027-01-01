import { useEffect, useRef, type ReactNode } from 'react'
import { AccountMenu } from '@/components/account-menu'
import type { ProjectSnapshot, ScreenName } from '@/components/sidebar'
import { Input } from '@/components/ui/input'
import { useUi } from '@/lib/language'
import type { FolioFinding, Reviewer } from '@/lib/types'

export function Shell({
  project,
  screen,
  reviewCount,
  snapshot,
  reviewer,
  query,
  findings,
  onQuery,
  onNavigate,
  children,
}: {
  project: string
  screen: ScreenName
  reviewCount: number
  snapshot: ProjectSnapshot | null
  reviewer: Reviewer | null
  query: string
  findings?: FolioFinding[]
  onQuery: (query: string) => void
  onNavigate: (screen: ScreenName) => void
  onFolio?: () => void
  children: ReactNode
}) {
  const { t } = useUi()
  const searchRef = useRef<HTMLInputElement>(null)
  const findingCount = findings?.length ?? 0
  const total = snapshot ? snapshot.confirmed + snapshot.proposed + snapshot.errors : 0
  const boardActive = screen === 'board' || screen === 'add' || screen === 'item' || screen === 'BR' || screen === 'AR' || screen === 'DT' || screen === 'HR'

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
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 grid min-h-14 grid-cols-1 items-center gap-3 border-b border-border bg-card px-4 py-2 md:px-6 lg:h-14 lg:grid-cols-[1fr_auto_1fr] lg:gap-4 lg:py-0">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 border-0 bg-transparent p-0 text-md font-bold tracking-[-0.02em] text-foreground"
            onClick={() => onNavigate('board')}
          >
            <span className="grid size-6 place-items-center rounded-sm bg-foreground text-xs font-bold text-card">P</span>
            Premisa
          </button>
          <span className="truncate rounded-full border border-border bg-muted px-2 py-1 font-mono text-xs text-muted-foreground" title={project}>
            {project}
          </span>
        </div>

        <nav className="flex min-w-0 justify-start overflow-x-auto lg:justify-center" aria-label={t('nav.screens')}>
          <div className="inline-flex items-center gap-1 rounded-md border border-border bg-muted p-1">
            <Tab active={boardActive} onClick={() => onNavigate('board')}>
              {t('nav.board')}
            </Tab>
            <Tab active={screen === 'review'} onClick={() => onNavigate('review')}>
              {t('nav.review')}
              {reviewCount > 0 ? (
                <span
                  className={`grid h-5 min-w-5 place-items-center rounded-sm px-1 font-mono text-xs font-semibold tabular-nums ${
                    screen === 'review' ? 'bg-muted text-foreground' : 'bg-status-proposed-soft text-status-proposed-text'
                  }`}
                >
                  {reviewCount}
                </span>
              ) : null}
            </Tab>
            <Tab active={screen === 'generate'} onClick={() => onNavigate('generate')}>
              {t('nav.generateShort')}
            </Tab>
          </div>
        </nav>

        <div className="flex min-w-0 items-center justify-end gap-3">
          <div className="relative min-w-0 flex-1 lg:w-[200px] lg:flex-none">
            <Input
              ref={searchRef}
              value={query}
              aria-label={t('nav.search')}
              placeholder={t('nav.searchPlaceholder')}
              className="h-9 w-full bg-surface-subtle pr-8 pl-3 text-sm shadow-none lg:w-[200px]"
              onChange={(event) => onQuery(event.target.value)}
            />
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-sm border border-border bg-card px-1 font-mono text-xs text-text-muted">
              ⌘K
            </span>
          </div>
          {snapshot ? (
            <div className="hidden items-center gap-2 text-xs whitespace-nowrap text-muted-foreground xl:inline-flex">
              <span>{t('topbar.confirmed', { confirmed: snapshot.confirmed, total })}</span>
              {findingCount > 0 ? (
                <span className="finding-pill">
                  <span className="finding-dot" aria-hidden="true" />
                  {t(findingCount === 1 ? 'topbar.finding.one' : 'topbar.finding.many', { count: findingCount })}
                </span>
              ) : null}
            </div>
          ) : null}
          <AccountMenu
            reviewer={reviewer}
            loaded={snapshot !== null}
            onNavigate={onNavigate}
            onSearch={() => searchRef.current?.focus()}
          />
          <div className="folio-home-anchor" data-folio-anchor="home" aria-hidden="true" />
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-[1280px] bg-background px-4 py-4 md:px-6">{children}</main>
    </div>
  )
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      className={`inline-flex h-8 items-center gap-2 rounded-sm px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ${
        active ? 'bg-card text-foreground shadow-sm' : 'bg-transparent text-muted-foreground hover:text-foreground'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
