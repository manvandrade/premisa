import path from 'node:path'
import { Hono, type Context } from 'hono'
import { buildIndex } from '../core/build-index'
import { inspectSourceRef, runCheck } from '../core/check'
import { loadConfig } from '../core/config'
import { buildExtractPrompt } from '../core/extract-prompt'
import { loadContext } from '../core/load-context'
import { presentBoard } from '../core/present-board'
import { listSources, saveSource } from '../core/save-source'
import { confirmItem, discardItem, writeItem } from '../core/write-item'

const SOURCE_PATH = /^sources\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/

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

  app.get('/api/board', (c) => {
    return c.json(presentBoard(root))
  })

  app.get('/api/summary', (c) => {
    const loaded = loadContext(root)
    const index = buildIndex(loaded.items.map((entry) => entry.item))
    return c.json({ byType: index.counts.byType, byStatus: index.counts.byStatus })
  })

  app.get('/api/sources', (c) => {
    return c.json({ sources: listSources(root) })
  })

  app.get('/api/config', (c) => {
    const loaded = loadConfig(root)
    if (!loaded.ok) return c.json({ code: 'invalid', message: loaded.message }, 400)
    return c.json({ layers: loaded.config.layers })
  })

  app.post('/api/sources', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid-content', message: body.message }, 400)
    const name = field(body.value, 'name')
    const content = field(body.value, 'content')
    if (typeof name !== 'string') return c.json({ code: 'invalid-name', message: 'Invalid source name' }, 400)
    if (typeof content !== 'string') return c.json({ code: 'invalid-content', message: 'Source content must be text' }, 400)

    const result = saveSource(root, name, content)
    if (result.ok) return c.json({ name: result.name, path: result.path }, 201)
    const status = result.code === 'already-exists' ? 409 : result.code === 'too-large' ? 413 : 400
    return c.json({ code: result.code, message: result.message, ...(result.path ? { path: result.path } : {}) }, status)
  })

  app.post('/api/prompt', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const sourcePath = field(body.value, 'sourcePath')
    if (typeof sourcePath !== 'string' || !SOURCE_PATH.test(sourcePath)) {
      return c.json({ code: 'invalid-name', message: 'Invalid source path' }, 400)
    }

    const fileName = sourcePath.slice('sources/'.length)
    if (!listSources(root).includes(fileName)) {
      return c.json({ code: 'missing-source', message: 'Source file does not exist' }, 400)
    }

    const config = loadConfig(root)
    if (!config.ok) return c.json({ code: 'invalid', message: config.message }, 400)

    const ids = [...new Set(loadContext(root).items.map((entry) => entry.item.id))].sort()
    return c.json({ prompt: buildExtractPrompt(sourcePath, config.config, ids) })
  })

  app.post('/api/items', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)

    const item: Record<string, unknown> = { ...body.value, status: 'propuesto' }
    if (typeof item.source === 'string') {
      const source = inspectSourceRef(root, item.source)
      if (!source.ok) return c.json({ code: source.code, message: source.message }, 400)
    }

    const result = writeItem(root, item)
    if (result.ok) return c.json({ id: path.basename(result.file, '.md'), status: 'propuesto' as const }, 201)
    const status = result.code === 'already-exists' ? 409 : 400
    return c.json({ code: result.code, message: result.message }, status)
  })

  app.delete('/api/items/:id', (c) => {
    const id = c.req.param('id')
    const result = discardItem(root, id)
    if (result.ok) return c.json({ id, discarded: true as const })
    const status = result.code === 'not-found' || result.code === 'invalid-id' ? 404 : result.code === 'confirmed' ? 409 : 400
    return c.json({ code: result.code, message: result.message }, status)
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

async function readJson(
  c: Context,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; message: string }> {
  let value: unknown
  try {
    value = await c.req.json()
  } catch {
    return { ok: false, message: 'Invalid JSON' }
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, message: 'Invalid JSON' }
  }
  return { ok: true, value: value as Record<string, unknown> }
}

function field(value: Record<string, unknown>, key: string): unknown {
  return value[key]
}
