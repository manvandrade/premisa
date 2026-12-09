import { Hono } from 'hono'
import { buildIndex } from '../core/build-index'
import { runCheck } from '../core/check'
import { loadContext } from '../core/load-context'
import { confirmItem } from '../core/write-item'

export function createApp(root: string): Hono {
  const app = new Hono()

  app.get('/api/items', (c) => {
    const loaded = loadContext(root)
    const check = runCheck(root)
    return c.json({
      items: loaded.items.map(({ item }) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        status: item.status,
        source: item.source,
      })),
      issues: check.issues,
    })
  })

  app.get('/api/summary', (c) => {
    const loaded = loadContext(root)
    const index = buildIndex(loaded.items.map((entry) => entry.item))
    return c.json({ byType: index.counts.byType, byStatus: index.counts.byStatus })
  })

  app.post('/api/items/:id/confirm', (c) => {
    const id = c.req.param('id')
    const result = confirmItem(root, id)
    if (result.ok) {
      if (result.changed) return c.json({ id, status: 'confirmado' as const })
      return c.json({ code: result.code, message: result.message }, 409)
    }
    const status = result.code === 'not-found' || result.code === 'invalid-id' ? 404 : 400
    return c.json({ code: result.code, message: result.message }, status)
  })

  return app
}
