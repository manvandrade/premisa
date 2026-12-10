import { ChevronRight, CircleUser, Search } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Sidebar, type ProjectSnapshot, type ScreenName, type TypeProgress } from '@/components/sidebar'
import type { ItemType } from '@/lib/types'

export function Shell({
  project,
  screen,
  crumb,
  activeType,
  progress,
  reviewCount,
  snapshot,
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
  query: string
  onQuery: (query: string) => void
  onNavigate: (screen: ScreenName) => void
  onOpenType: (type: ItemType) => void
  children: ReactNode
}) {
  const searchRef = useRef<HTMLInputElement>(null)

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
    <div className="min-h-screen bg-background text-foreground md:flex">
      <Sidebar
        project={project}
        screen={screen}
        activeType={activeType}
        reviewCount={reviewCount}
        snapshot={snapshot}
        progress={progress}
        onNavigate={onNavigate}
        onOpenType={onOpenType}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-border bg-white px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="truncate text-muted">{project}</span>
            <ChevronRight size={14} className="shrink-0 text-stone-300" />
            <span className="truncate font-medium">{crumb}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <label className="relative block">
              <span className="sr-only">Buscar reglas, IDs</span>
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                ref={searchRef}
                value={query}
                placeholder="Buscar reglas, IDs..."
                className="h-9 w-44 rounded-lg border border-border bg-white pr-12 pl-9 text-sm outline-none placeholder:text-stone-400 focus:border-foreground sm:w-64"
                onChange={(event) => onQuery(event.target.value)}
              />
              <kbd className="pointer-events-none flex items-center gap-1 absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border bg-stone-50 px-1.5 py-0.5 text-[10px] text-muted">
                <span className="font-mono text-[12px]">⌘</span> K
              </kbd>
            </label>
            <ChromeIcon label="Cuenta">
              <CircleUser size={16} />
            </ChromeIcon>
          </div>
        </header>
        <main className="min-w-0 flex-1 bg-[#f7f7f6] px-4 py-5 md:px-6">{children}</main>
      </div>
    </div>
  )
}

function ChromeIcon({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span
      className="grid size-9 place-items-center rounded-lg border border-border bg-white text-stone-600"
      aria-hidden="true"
      title={label}
    >
      {children}
    </span>
  )
}
