import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { AddContext } from '@/components/add-context'
import { Board, countBoard } from '@/components/board'
import { GenerateScreen, ItemScreen, ReviewScreen, SettingsScreen, TypeScreen } from '@/components/screens'
import { Shell } from '@/components/shell'
import { ApiError, apiFetch, discardItem, restoreItem, setStatus } from '@/lib/api'
import { Toaster } from 'sonner'
import { showUndoToast } from '@/components/undo-toast'
import { missingContext } from '@/lib/format'
import type { ScreenName, TypeProgress } from '@/components/sidebar'
import type { BoardData, ItemType } from '@/lib/types'

const emptyProgress = (): TypeProgress => ({
  BR: { confirmed: 0, total: 0 },
  AR: { confirmed: 0, total: 0 },
  DT: { confirmed: 0, total: 0 },
  HR: { confirmed: 0, total: 0 },
})

const loadError = 'El servidor local no responde. Revisa que npm run dev siga en marcha.'
const sessionError = 'Esta pestaña no tiene el token de la sesión. Ciérrala y vuelve a abrir premisa.'

function describeLoadError(caught: unknown): string {
  if (caught instanceof ApiError && caught.status === 401) return sessionError
  return loadError
}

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

const typeTitle: Record<ItemType, string> = {
  BR: 'Reglas de negocio',
  AR: 'Arquitectura',
  DT: 'Estructuras de datos',
  HR: 'Reglas de calidad',
}

function isType(screen: ScreenName): screen is ItemType {
  return screen === 'BR' || screen === 'AR' || screen === 'DT' || screen === 'HR'
}

export function App() {
  const [screen, setScreen] = useState<ScreenName>('board')
  const [itemId, setItemId] = useState<string | null>(null)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const [returnTo, setReturnTo] = useState<ScreenName>('board')
  const [data, setData] = useState<BoardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [focusId, setFocusId] = useState<string | null>(null)
  const [reviewed, setReviewed] = useState(0)
  const [editing, setEditing] = useState(false)

  // Every screen change starts at the top. Layout effect so it runs before child effects
  // that scroll to a specific spot (e.g. the edit form on the item screen).
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [screen, itemId])

  const load = useCallback(async () => apiFetch<BoardData>('/api/board'), [])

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
    if (error instanceof ApiError && error.status === 409) return 'Otro cambio llegó antes: recarga la lista y vuelve a intentarlo.'
    if (error instanceof ApiError && error.status === 401) return sessionError
    if (error instanceof ApiError && error.status === 403) return 'El servidor solo acepta cambios desde la interfaz local.'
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
          verb: status === 'confirmado' ? 'confirmado' : 'volvió a revisión',
          onUndo: () => {
            if (counted) setReviewed((count) => Math.max(0, count - ids.length))
            void changeStatus(ids, status === 'confirmado' ? 'propuesto' : 'confirmado', { undo: false })
          },
        })
      }
      return true
    } catch (error) {
      setConfirmError(failure(error, status === 'confirmado' ? 'No se pudo confirmar.' : 'No se pudo volver a revisión.'))
      return false
    } finally {
      await reload()
      setPendingId(null)
    }
  }

  /** Discards proposed items; the server keeps their bytes briefly so "Deshacer" can restore them. */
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
          ? 'Un ítem confirmado no se descarta.'
          : ids.length === 1
            ? 'No se pudo descartar el ítem.'
            : `Se descartaron ${done.length} de ${ids.length}. No se pudo descartar el resto.`,
      )
      return false
    } finally {
      if (done.length > 0) {
        setReviewed((count) => count + done.length)
        showUndoToast({
          ids: done,
          verb: 'descartado',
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
      setConfirmError('Ya no se puede deshacer el descarte.')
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

  /** There is no in-app editor: "Editar" opens the item file block in its ficha. */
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
      ? 'Tablero'
      : screen === 'add'
        ? 'Agregar contexto'
        : screen === 'review'
          ? 'Revisión'
          : screen === 'generate'
            ? 'Generar archivos'
            : screen === 'settings'
              ? 'Ajustes'
              : screen === 'item'
                ? opened
                  ? `${typeTitle[opened.type]} / ${opened.id}`
                  : (itemId ?? 'Ficha')
                : typeTitle[screen]

  return (
    <Shell
      project={error ? 'Proyecto' : (data?.project ?? 'Proyecto')}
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
            setFocusId(null)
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
          onConfirm={(ids) => changeStatus(ids, 'confirmado', { source: 'review' })}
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
          onSendBack={(note) => changeStatus([itemId], 'propuesto', { note })}
        />
      ) : null}
      {data && screen === 'generate' ? <GenerateScreen data={data} onReview={() => openReview()} onOpenSettings={() => setScreen('settings')} onDestinationsSaved={() => void reload()} /> : null}
      {data && screen === 'settings' ? <SettingsScreen data={data} onSaved={() => void reload()} /> : null}
      </div>
      <Toaster position="bottom-right" offset={24} mobileOffset={16} toastOptions={{ unstyled: true }} />
      {!data && screen !== 'board' && screen !== 'add' ? (
        <p className="text-sm text-gray-500">{error ?? (loading ? 'Cargando contexto…' : 'No hay información del proyecto.')}</p>
      ) : null}
    </Shell>
  )
}
