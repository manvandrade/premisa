import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { AddContext } from '@/components/add-context'
import { Board, countBoard } from '@/components/board'
import { GenerateScreen, ItemScreen, ReviewScreen, SettingsScreen, TypeScreen } from '@/components/screens'
import { Shell } from '@/components/shell'
import { ApiError, apiFetch, confirmItem, discardItem, restoreItem, setStatus } from '@/lib/api'
import { Toaster } from 'sonner'
import { showUndoToast } from '@/components/undo-toast'
import { missingContext } from '@/lib/format'
import { FolioProvider } from '@/lib/folio-provider'
import { LanguageProvider, readStoredLanguage, useUi } from '@/lib/language'
import { typeTitle } from '@/i18n'
import type { ScreenName, TypeProgress } from '@/components/sidebar'
import type { BoardData, ItemType } from '@/lib/types'

const emptyProgress = (): TypeProgress => ({
  BR: { confirmed: 0, total: 0 },
  AR: { confirmed: 0, total: 0 },
  DT: { confirmed: 0, total: 0 },
  HR: { confirmed: 0, total: 0 },
})

function progressOf(data: BoardData | null): TypeProgress {
  const progress = emptyProgress()
  for (const item of data?.items ?? []) {
    const row = progress[item.type]
    row.total += 1
    if (item.status === 'confirmado') row.confirmed += 1
  }
  for (const rejected of data?.rejected ?? []) {
    if (rejected.type) progress[rejected.type].total += 1
  }
  return progress
}

function isType(screen: ScreenName): screen is ItemType {
  return screen === 'BR' || screen === 'AR' || screen === 'DT' || screen === 'HR'
}

export function App() {
  const [data, setData] = useState<BoardData | null>(null)
  return (
    <LanguageProvider language={data?.language ?? readStoredLanguage()}>
      <AppShell data={data} setData={setData} />
    </LanguageProvider>
  )
}

function AppShell({ data, setData }: { data: BoardData | null; setData: (data: BoardData | null) => void }) {
  const { t, lang } = useUi()
  const [screen, setScreen] = useState<ScreenName>('board')
  const [itemId, setItemId] = useState<string | null>(null)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const [returnTo, setReturnTo] = useState<ScreenName>('board')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [reviewed, setReviewed] = useState(0)
  const [editing, setEditing] = useState(false)

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [screen, itemId])

  const load = useCallback(async () => apiFetch<BoardData>('/api/board'), [])

  function describeLoadError(caught: unknown): string {
    if (caught instanceof ApiError && caught.status === 401) return t('load.session')
    return t('load.error')
  }

  useEffect(() => {
    let cancel = false

    const run = async () => {
      try {
        const next = await load()
        if (cancel) return
        setData(next)
        setError(null)
      } catch (caught) {
        if (cancel) return
        setError(describeLoadError(caught))
      } finally {
        if (!cancel) setLoading(false)
      }
    }

    void run()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void run()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancel = true
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [load])

  async function reload() {
    try {
      setData(await load())
      setError(null)
    } catch (caught) {
      setError(describeLoadError(caught))
    }
  }

  type ChangeSource = 'review' | 'other'

  function failure(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.status === 409) return t('error.conflict')
    if (error instanceof ApiError && error.status === 401) return t('load.session')
    if (error instanceof ApiError && error.status === 403) return t('error.forbidden')
    return fallback
  }

  /** Moves items between propuesto and confirmado, with an 8 s undo toast. */
  async function changeStatus(
    ids: string[],
    status: 'propuesto' | 'confirmado',
    options: { note?: string; source?: ChangeSource; undo?: boolean } = {},
  ): Promise<boolean> {
    if (ids.length === 0) return true
    setPendingId(ids.length === 1 ? ids[0]! : '*')
    setConfirmError(null)
    try {
      await setStatus(ids, status, options.note)
      const counted = options.source === 'review' && status === 'confirmado'
      if (counted) setReviewed((count) => count + ids.length)
      if (options.undo !== false) {
        showUndoToast({
          ids,
          verb: status === 'confirmado' ? 'confirmed' : 'sentBack',
          onUndo: () => {
            if (counted) setReviewed((count) => Math.max(0, count - ids.length))
            void changeStatus(ids, status === 'confirmado' ? 'propuesto' : 'confirmado', { undo: false })
          },
        })
      }
      return true
    } catch (error) {
      setConfirmError(failure(error, status === 'confirmado' ? t('error.confirm') : t('error.sendBack')))
      return false
    } finally {
      await reload()
      setPendingId(null)
    }
  }

  /** Confirms one proposal and marks the selected confirmed items as replaced by it. */
  async function confirmAndSupersede(id: string, supersedes: string[]): Promise<boolean> {
    setPendingId(id)
    setConfirmError(null)
    try {
      await confirmItem(id, supersedes)
      setReviewed((count) => count + 1)
      return true
    } catch (error) {
      setConfirmError(failure(error, t('error.confirm')))
      return false
    } finally {
      await reload()
      setPendingId(null)
    }
  }

  /** Discards proposed items; the server keeps their bytes briefly so undo can restore them. */
  async function discardMany(ids: string[]): Promise<boolean> {
    if (ids.length === 0) return true
    setPendingId(ids.length === 1 ? ids[0]! : '*')
    setConfirmError(null)
    const done: string[] = []
    try {
      for (const id of ids) {
        await discardItem(id)
        done.push(id)
      }
      return true
    } catch (error) {
      setConfirmError(
        error instanceof ApiError && error.status === 409
          ? t('error.discardConfirmed')
          : ids.length === 1
            ? t('error.discardOne')
            : t('error.discardMany', { done: done.length, total: ids.length }),
      )
      return false
    } finally {
      if (done.length > 0) {
        setReviewed((count) => count + done.length)
        showUndoToast({
          ids: done,
          verb: 'discarded',
          onUndo: () => {
            setReviewed((count) => Math.max(0, count - done.length))
            void restoreMany(done)
          },
        })
      }
      await reload()
      setPendingId(null)
    }
  }

  async function restoreMany(ids: string[]) {
    setConfirmError(null)
    try {
      for (const id of ids) await restoreItem(id)
    } catch {
      setConfirmError(t('error.undoDiscard'))
    } finally {
      await reload()
    }
  }

  function openReview(id?: string) {
    if (id) setReviewId(id)
    setScreen('review')
  }

  function openItem(id: string) {
    setReturnTo(screen === 'item' ? returnTo : screen)
    setItemId(id)
    setEditing(false)
    setScreen('item')
  }

  /** There is no in-app editor: Edit opens the item file block in its ficha. */
  function editItem(id: string) {
    openItem(id)
    setEditing(true)
  }

  const counts = data ? countBoard(data) : null
  const progress = progressOf(data)
  const opened = data?.items.find((item) => item.id === itemId)
  const activeType = isType(screen) ? screen : opened?.type ?? null
  const crumb =
    screen === 'board'
      ? t('nav.board')
      : screen === 'add'
        ? t('nav.add')
        : screen === 'review'
          ? t('nav.review')
          : screen === 'generate'
            ? t('nav.generate')
            : screen === 'settings'
              ? t('nav.settings')
              : screen === 'item'
                ? opened
                  ? `${typeTitle(lang, opened.type)} / ${opened.id}`
                  : (itemId ?? t('nav.item'))
                : typeTitle(lang, screen)

  const projectFallback = t('project.fallback')

  const onFolio = () => {
    const first = data?.findings?.find((finding) => finding.itemId)?.itemId
    if (!first) return
    const inReview = data?.items.some((item) => item.id === first && item.status === 'propuesto') || data?.issues.some((issue) => issue.file.endsWith(`${first}.md`))
    if (inReview) {
      setReviewId(first)
      setScreen('review')
      return
    }
    setItemId(first)
    setScreen('item')
  }

  return (
    <FolioProvider findings={data?.findings} onFolio={onFolio}>
    <Shell
      project={error ? projectFallback : (data?.project ?? projectFallback)}
      screen={screen}
      crumb={crumb}
      activeType={activeType}
      progress={progress}
      reviewCount={counts?.waiting ?? 0}
      snapshot={
        data && counts
          ? {
              confirmed: counts.confirmed,
              proposed: counts.proposed,
              errors: counts.errors,
              layers: data.layers,
              missing: missingContext(data.issues),
            }
          : null
      }
      reviewer={data?.reviewer ?? null}
      query={query}
      onQuery={setQuery}
      onNavigate={setScreen}
      onOpenType={(type) => setScreen(type)}
      findings={data?.findings}
      onFolio={onFolio}
    >
      <div key={screen === 'item' ? `item:${itemId}` : screen} className="animate-screen-in">
      {screen === 'board' ? (
        <Board
          data={data}
          error={error}
          loading={loading}
          query={query}
          confirmError={confirmError}
          onAdd={() => {
            setScreen('add')
          }}
          onReview={openReview}
          onOpenType={(type) => setScreen(type)}
          onGenerate={() => setScreen('generate')}
          pendingId={pendingId}
          onConfirm={(id) => void changeStatus([id], 'confirmado')}
          onDiscard={(id) => void discardMany([id])}
          onOpenItem={openItem}
        />
      ) : null}
      {screen === 'add' ? (
        <AddContext
          items={data?.items ?? []}
          onCreated={() => void reload()}
          onReview={() => openReview()}
        />
      ) : null}
      {data && screen === 'review' ? (
        <ReviewScreen
          data={data}
          selectedId={reviewId}
          pendingId={pendingId}
          confirmError={confirmError}
          onSelect={setReviewId}
          onOpenItem={openItem}
          reviewed={reviewed}
          onConfirm={(ids, supersedes) =>
            supersedes && supersedes.length > 0 && ids.length === 1
              ? confirmAndSupersede(ids[0]!, supersedes)
              : changeStatus(ids, 'confirmado', { source: 'review' })
          }
          onDiscard={discardMany}
          onEdit={editItem}
        />
      ) : null}
      {data && isType(screen) ? (
        <TypeScreen
          data={data}
          type={screen}
          pendingId={pendingId}
          onOpenItem={openItem}
          onEdit={editItem}
          onReview={openReview}
          onSendBack={(ids) => changeStatus(ids, 'propuesto')}
        />
      ) : null}
      {data && screen === 'item' && itemId ? (
        <ItemScreen
          data={data}
          id={itemId}
          pendingId={pendingId}
          editing={editing}
          onBack={() => setScreen(returnTo === 'item' ? 'board' : returnTo)}
          onEdit={() => setEditing(true)}
          onEdited={() => setEditing(false)}
          onReview={openReview}
          onOpenType={(type) => setScreen(type)}
          onOpenItem={openItem}
          onSendBack={(note) => changeStatus([itemId], 'propuesto', { note })}
        />
      ) : null}
      {data && screen === 'generate' ? <GenerateScreen data={data} onReview={() => openReview()} onOpenSettings={() => setScreen('settings')} onDestinationsSaved={() => void reload()} /> : null}
      {data && screen === 'settings' ? <SettingsScreen data={data} onSaved={() => void reload()} /> : null}
      </div>
      <Toaster position="bottom-right" offset={24} mobileOffset={16} toastOptions={{ unstyled: true }} />
      {!data && screen !== 'board' && screen !== 'add' ? (
        <p className="text-sm text-gray-500">{error ?? (loading ? t('load.loading') : t('load.empty'))}</p>
      ) : null}
    </Shell>
    </FolioProvider>
  )
}
