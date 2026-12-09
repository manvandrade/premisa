import { useCallback, useEffect, useState } from 'react'
import { AddContext } from '@/components/add-context'
import { Board } from '@/components/board'
import { Sidebar } from '@/components/sidebar'
import { apiFetch } from '@/lib/api'
import type { BoardData, ItemIssue, ItemRow, Summary } from '@/lib/types'

const loadError = 'El servidor local no responde. Revisa que npm run dev siga en marcha.'

export function App() {
  const [screen, setScreen] = useState<'board' | 'add'>('board')
  const [data, setData] = useState<BoardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [itemsBody, summary] = await Promise.all([
      apiFetch<{ items: ItemRow[]; issues: ItemIssue[] }>('/api/items'),
      apiFetch<Summary>('/api/summary'),
    ])
    return { items: itemsBody.items, issues: itemsBody.issues, summary }
  }, [])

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

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar summary={error ? null : (data?.summary ?? null)} screen={screen} onNavigate={setScreen} />
      {screen === 'board' ? (
        <Board
          data={data}
          error={error}
          loading={loading}
          confirmError={confirmError}
          pendingId={pendingId}
          onConfirm={(id) => void confirm(id)}
        />
      ) : (
        <AddContext ids={data?.items.map((item) => item.id) ?? []} onCancel={() => setScreen('board')} onCreated={() => void reload()} />
      )}
    </div>
  )
}
