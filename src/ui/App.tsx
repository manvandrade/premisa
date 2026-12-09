import { useEffect, useState } from 'react'
import { Board } from '@/components/board'
import { Sidebar } from '@/components/sidebar'
import type { BoardData, ItemIssue, ItemRow, Summary } from '@/lib/types'

const loadError = 'El servidor local no responde. Revisa que npm run dev siga en marcha.'

export function App() {
  const [data, setData] = useState<BoardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancel = false

    const load = async () => {
      try {
        const [itemsResponse, summaryResponse] = await Promise.all([fetch('/api/items'), fetch('/api/summary')])
        if (!itemsResponse.ok || !summaryResponse.ok) throw new Error(loadError)
        const itemsBody = (await itemsResponse.json()) as { items: ItemRow[]; issues: ItemIssue[] }
        const summary = (await summaryResponse.json()) as Summary
        if (cancel) return
        setData({ items: itemsBody.items, issues: itemsBody.issues, summary })
        setError(null)
      } catch {
        if (cancel) return
        setError(loadError)
      } finally {
        if (!cancel) setLoading(false)
      }
    }

    void load()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancel = true
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar summary={error ? null : (data?.summary ?? null)} />
      <Board data={data} error={error} loading={loading} />
    </div>
  )
}
