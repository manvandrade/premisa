import { useCallback, useEffect, useState } from 'react'
import { AddContext } from '@/components/add-context'
import { Board, countBoard } from '@/components/board'
import { GenerateScreen, ItemScreen, ReviewScreen, SettingsScreen, TypeScreen } from '@/components/screens'
import { Shell } from '@/components/shell'
import { ApiError, apiFetch } from '@/lib/api'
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

  const load = useCallback(async () => apiFetch<BoardData>('/api/board'), [])

  useEffect(() => {
    let cancel = false

    const run = async () => {
      try {
        const next = await load()
        if (cancel) return
        setData(next)
        setError(null)
      } catch {
        if (cancel) return
        setError(loadError)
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
    } catch {
      setError(loadError)
    }
  }

  async function confirm(id: string) {
    setPendingId(id)
    setConfirmError(null)
    try {
      await apiFetch(`/api/items/${encodeURIComponent(id)}/confirm`, { method: 'POST' })
      await reload()
    } catch {
      setConfirmError('No se pudo confirmar el ítem.')
    } finally {
      setPendingId(null)
    }
  }

  async function confirmAll() {
    const ids = data?.items.filter((item) => item.status === 'propuesto').map((item) => item.id) ?? []
    if (ids.length === 0) return
    setPendingId('*')
    setConfirmError(null)
    try {
      for (const id of ids) {
        await apiFetch(`/api/items/${encodeURIComponent(id)}/confirm`, { method: 'POST' })
      }
      await reload()
    } catch {
      setConfirmError('No se pudo confirmar el ítem.')
      await reload()
    } finally {
      setPendingId(null)
    }
  }

  async function discard(id: string) {
    setPendingId(id)
    setConfirmError(null)
    try {
      await apiFetch(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' })
      await reload()
    } catch (error) {
      setConfirmError(
        error instanceof ApiError && error.status === 409
          ? 'Un ítem confirmado no se descarta.'
          : 'No se pudo descartar el ítem.',
      )
    } finally {
      setPendingId(null)
    }
  }

  function openReview(id?: string) {
    if (id) setReviewId(id)
    setScreen('review')
  }

  function openItem(id: string) {
    setReturnTo(screen === 'item' ? returnTo : screen)
    setItemId(id)
    setScreen('item')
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
          onConfirm={(id) => void confirm(id)}
          onDiscard={(id) => void discard(id)}
        />
      ) : null}
      {data && isType(screen) ? <TypeScreen data={data} type={screen} onOpenItem={openItem} /> : null}
      {data && screen === 'item' && itemId ? (
        <ItemScreen data={data} id={itemId} onBack={() => setScreen(returnTo === 'item' ? 'board' : returnTo)} />
      ) : null}
      {data && screen === 'generate' ? <GenerateScreen data={data} onReview={() => openReview()} /> : null}
      {data && screen === 'settings' ? <SettingsScreen data={data} onSaved={() => void reload()} /> : null}
      {!data && screen !== 'board' && screen !== 'add' ? (
        <p className="text-sm text-[#6f6f6d]">{error ?? (loading ? 'Cargando contexto…' : 'No hay información del proyecto.')}</p>
      ) : null}
    </Shell>
  )
}
