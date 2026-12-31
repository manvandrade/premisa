import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { containProjectPath, resolveContainedPath } from '../core/project-path'
import { createSessionToken, tokensMatch } from './token'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { buildIndex } from '../core/build-index'
import { inspectSourceRef, runCheck } from '../core/check'
import { loadConfig } from '../core/config'
import { readIdPrefixes, type IdPrefixes } from '../core/id-prefixes'
import { buildExtractPrompt } from '../core/extract-prompt'
import { exportLanguage, resolveLanguage } from '../core/i18n'
import { initContext } from '../core/init-context'
import { loadContext } from '../core/load-context'
import { presentBoard } from '../core/present-board'
import { saveDestinations, saveSettings } from '../core/save-settings'
import { listSources, saveSource } from '../core/save-source'
import { defaultRegistry } from '../core/adapters'
import { configuredDestinations, type Destinations } from '../core/export-registry'
import { resolveExportAdapters, withOrphanAdapters } from '../core/resolve-adapters'
import { deleteOrphanExport, readExportFiles, writeExports } from '../core/write-exports'
import { itemToExport } from '../core/render-export'
import { readLock } from '../core/export-lock'
import { readFormatStatus, type FormatStatus } from '../core/migrations'
import { itemFile as premisaItemFile } from '../core/paths'
import { confirmItem, discardItem, setItemStatus, setItemsStatus, writeFileAtomic, writeItem, type SetStatusCode } from '../core/write-item'
import { openLocalFile } from './open-file'

const ITEM_ID = /^[A-Z]{2,4}-\d{3}$/
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])
/** How long a discarded item can be restored by "Deshacer". */
export const RESTORE_WINDOW_MS = 60_000

const SOURCE_PATH = /^sources\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/

export function createApp(root: string, options: { format?: FormatStatus; uiDir?: string; token?: string; openFile?: (file: string) => void } = {}): Hono {
  const app = new Hono()
  const discarded = new Map<string, { content: Buffer; at: number }>()
  const format = options.format ?? readFormatStatus(root)
  const token = options.token ?? createSessionToken()
  const openFile = options.openFile ?? openLocalFile

  // Host and Origin first, then the session token. Static files do not need the token.
  app.use(async (c, next) => {
    if (!isLocalHost(c.req.header('host')) || !isLocalOrigin(c.req.header('origin'))) {
      return c.json({ code: 'forbidden', message: 'Only the local Premisa UI can change files' }, 403)
    }
    if (isApiPath(c.req.path) && !tokensMatch(token, c.req.header('x-premisa-token'))) {
      return c.json({ code: 'unauthorized', message: 'Invalid session token' }, 401)
    }
    return next()
  })

  app.get('/api/status', (c) => {
    return c.json({ format })
  })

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
    return c.json({
      layers: loaded.config.layers,
      idPrefixes: readIdPrefixes(loaded.config as Record<string, unknown>),
    })
  })

  app.get('/api/exports', (c) => {
    return c.json(readExportFiles(root))
  })

  app.post('/api/exports', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const input = exportInput(root, body.value)
    if (!input) return c.json({ code: 'invalid', message: 'Invalid export' }, 400)
    const result = writeExports(root, input.files, input.includeProposed)
    if (!result.ok) {
      const status = result.code === 'missing-context' ? 404 : result.code === 'destination-disabled' ? 403 : 400
      return c.json(result, status)
    }
    return c.json({ written: result.written })
  })

  app.post('/api/exports/orphan', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const value = body.value as Record<string, unknown>
    if (typeof value.path !== 'string') return c.json({ code: 'invalid', message: 'Invalid orphan' }, 400)
    const result = deleteOrphanExport(root, value.path, { confirm: value.confirm === true })
    if (!result.ok) return c.json(result, result.code === 'escaped-path' ? 400 : 400)
    return c.json(result)
  })

  app.post('/api/context', (c) => {
    const result = initContext(root)
    if (result.ok) return c.json({ created: true }, 201)
    const status = result.message.includes('already exists') ? 409 : 400
    return c.json({ code: 'invalid', message: result.message }, status)
  })

  app.post('/api/config', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const settings = settingsInput(body.value)
    if (!settings) return c.json({ code: 'invalid', message: 'Invalid config' }, 400)
    const result = saveSettings(root, settings)
    if (!result.ok) return c.json({ code: 'invalid', message: result.message }, 400)
    return c.json({ saved: true })
  })

  app.post('/api/destinations', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const value = body.value as Record<string, unknown>
    const destinations = destinationsInput(value?.destinations)
    if (!destinations) return c.json({ code: 'invalid', message: 'Invalid destinations' }, 400)
    const result = saveDestinations(root, destinations)
    if (!result.ok) return c.json({ code: 'invalid', message: result.message }, 400)
    return c.json({ saved: true })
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

  app.post('/api/sources/open', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const sourcePath = field(body.value, 'path')
    if (typeof sourcePath !== 'string' || !SOURCE_PATH.test(sourcePath)) {
      return c.json({ code: 'invalid-name', message: 'Invalid source path' }, 400)
    }

    const fileName = sourcePath.slice('sources/'.length)
    if (!listSources(root).includes(fileName)) {
      return c.json({ code: 'missing-source', message: 'Source file does not exist' }, 404)
    }

    const contained = resolveContainedPath(root, `.premisa/${sourcePath}`)
    if (!contained.ok) return c.json({ code: 'invalid-name', message: 'Invalid source path' }, 400)
    openFile(contained.file)
    return c.json({ opened: true })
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
    return c.json({ prompt: buildExtractPrompt(sourcePath, config.config, ids, resolveLanguage(config.config.language)) })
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
    const file = ITEM_ID.test(id) ? itemFile(root, id) : null
    const content = file && existsSync(file) ? readFileSync(file) : null
    const result = discardItem(root, id)
    if (result.ok) {
      if (content) discarded.set(id, { content, at: Date.now() })
      return c.json({ id, discarded: true as const })
    }
    const status = result.code === 'not-found' || result.code === 'invalid-id' ? 404 : result.code === 'confirmed' ? 409 : 400
    return c.json({ code: result.code, message: result.message }, status)
  })

  app.post('/api/items/:id/confirm', async (c) => {
    const id = c.req.param('id')
    const supersedes = await readSupersedes(c)
    if (!supersedes.ok) return c.json({ code: 'invalid', message: supersedes.message }, 400)
    const result = confirmItem(root, id, supersedes.ids.length > 0 ? { supersedes: supersedes.ids } : undefined)
    if (result.ok) {
      if (result.changed) return c.json({ id, status: 'confirmado' as const })
      return c.json({ code: result.code, message: result.message }, 409)
    }
    const status = result.code === 'not-found' || result.code === 'invalid-id' ? 404 : 400
    return c.json({ code: result.code, message: result.message }, status)
  })

  app.post('/api/items/:id/restore', (c) => {
    const id = c.req.param('id')
    if (!ITEM_ID.test(id)) return c.json({ code: 'invalid-id', message: `Invalid id ${id}` }, 404)
    const entry = discarded.get(id)
    if (!entry || Date.now() - entry.at > RESTORE_WINDOW_MS) {
      discarded.delete(id)
      return c.json({ code: 'gone', message: `${id} can no longer be restored` }, 410)
    }
    const file = itemFile(root, id)
    if (existsSync(file)) return c.json({ code: 'already-exists', message: `Item ${id} already exists` }, 409)
    const safe = containProjectPath(root, file)
    if (!safe.ok) return c.json({ code: 'invalid', message: safe.message }, 400)
    writeFileAtomic(safe.file, entry.content)
    discarded.delete(id)
    return c.json({ id, restored: true as const })
  })

  app.patch('/api/items/status', async (c) => {
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const input = statusInput(body.value)
    const ids = body.value.ids
    if (!input || !Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string')) {
      return c.json({ code: 'invalid', message: 'Invalid status change' }, 400)
    }
    const result = setItemsStatus(root, ids as string[], input.status, input.note)
    if (result.ok) return c.json({ ids: result.changed, status: input.status })
    const status = result.code === 'duplicate-id' ? 400 : statusHttp(result.code)
    return c.json({ id: result.id, code: result.code, message: result.message }, status)
  })

  app.patch('/api/items/:id/status', async (c) => {
    const id = c.req.param('id')
    const body = await readJson(c)
    if (!body.ok) return c.json({ code: 'invalid', message: body.message }, 400)
    const input = statusInput(body.value)
    if (!input) return c.json({ code: 'invalid', message: 'Invalid status change' }, 400)
    const result = setItemStatus(root, id, input.status, input.note)
    if (result.ok) return c.json({ id, status: input.status, previous: result.previous })
    return c.json({ code: result.code, message: result.message }, statusHttp(result.code))
  })

  if (options.uiDir !== undefined) {
    const uiRoot = path.resolve(options.uiDir)
    const files = serveStatic({ root: uiRoot })
    app.use('*', async (c, next) => {
      if (isApiPath(c.req.path)) return next()
      return files(c, next)
    })
  }

  app.notFound((c) => {
    if (options.uiDir !== undefined && !blocksSpaFallback(c.req.path)) {
      const index = path.resolve(options.uiDir, 'index.html')
      if (existsSync(index)) return c.html(readFileSync(index, 'utf8'))
    }
    return c.json({ code: 'not-found', message: 'Not found' }, 404)
  })

  return app
}

function itemFile(root: string, id: string): string {
  return path.resolve(premisaItemFile(root, id))
}

function statusInput(value: Record<string, unknown>): { status: 'propuesto' | 'confirmado'; note?: string } | null {
  if (value.status !== 'propuesto' && value.status !== 'confirmado') return null
  if (value.review_note !== undefined && typeof value.review_note !== 'string') return null
  if (typeof value.review_note === 'string' && value.review_note.length > 2000) return null
  return typeof value.review_note === 'string' ? { status: value.status, note: value.review_note } : { status: value.status }
}

function statusHttp(code: SetStatusCode): 400 | 404 | 409 {
  if (code === 'not-found' || code === 'invalid-id') return 404
  if (code === 'unchanged') return 409
  return 400
}

function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}

/** index.html is only for UI routes. /api and any path that leaves the UI directory stay 404. */
function blocksSpaFallback(pathname: string): boolean {
  if (isApiPath(pathname)) return true
  let decoded = pathname
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return true
  }
  if (decoded.includes('\\') || decoded.includes('\0')) return true
  return decoded.split('/').some((segment) => segment === '..')
}

function isLocalHost(host: string | undefined): boolean {
  if (host === undefined) return true
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]
  return LOCAL_HOSTS.has(name ?? '')
}

function isLocalOrigin(origin: string | undefined): boolean {
  if (origin === undefined) return true
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOCAL_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}

async function readSupersedes(
  c: Context,
): Promise<{ ok: true; ids: string[] } | { ok: false; message: string }> {
  const contentType = c.req.header('content-type') ?? ''
  if (!contentType.includes('application/json')) return { ok: true, ids: [] }
  const body = await readJson(c)
  if (!body.ok) return body
  if (body.value.supersedes === undefined) return { ok: true, ids: [] }
  if (!Array.isArray(body.value.supersedes) || !body.value.supersedes.every((id) => typeof id === 'string')) {
    return { ok: false, message: 'Invalid supersedes' }
  }
  return { ok: true, ids: body.value.supersedes }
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

function exportInput(root: string, value: Record<string, unknown>): { files: string[]; includeProposed: boolean } | null {
  if (!Array.isArray(value.files) || value.files.length === 0) return null
  if (value.includeProposed !== undefined && typeof value.includeProposed !== 'boolean') return null
  const files: string[] = []
  for (const entry of value.files) {
    if (!isExportDoc(root, entry) || files.includes(entry)) continue
    files.push(entry)
  }
  if (files.length !== value.files.length) return null
  return { files, includeProposed: value.includeProposed === true }
}

function isExportDoc(root: string, value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (value === 'grok-build' || value === 'copilot') return true
  const config = loadConfig(root)
  const destinations = configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, defaultRegistry)
  const items = loadContext(root).items.map((entry) => itemToExport(entry.item, entry.body))
  const language = exportLanguage(config.ok ? config.config.language : undefined)
  const adapters = withOrphanAdapters(
    resolveExportAdapters(defaultRegistry, items, destinations, { includeProposed: true, language }),
    Object.keys(readLock(root).files),
    destinations,
    language,
  )
  return adapters.some((adapter) => adapter.id === value)
}

function settingsInput(value: Record<string, unknown>): {
  name: string
  language: string
  layers: string[]
  destinations: Destinations
  idPrefixes?: IdPrefixes
  product?: string
} | null {
  const destinations = value.destinations
  if (value.product !== undefined && (typeof value.product !== 'string' || value.product.length > MAX_PRODUCT)) return null
  if (typeof value.name !== 'string' || typeof value.language !== 'string' || !Array.isArray(value.layers)) return null
  const chosen = destinationsInput(destinations)
  if (!chosen) return null
  if (!value.layers.every((layer) => typeof layer === 'string')) return null
  const idPrefixes = readPostedPrefixes(value.idPrefixes)
  if (idPrefixes === null) return null
  return {
    name: value.name,
    language: value.language,
    layers: value.layers,
    destinations: chosen,
    ...(idPrefixes ? { idPrefixes } : {}),
    ...(typeof value.product === 'string' ? { product: value.product } : {}),
  }
}

/** Producto is a short paragraph for the brief, not a document. */
const MAX_PRODUCT = 4000

function readPostedPrefixes(value: unknown): IdPrefixes | undefined | null {
  if (value === undefined) return undefined
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const types = ['BR', 'AR', 'DT', 'HR'] as const
  const prefixes = {} as IdPrefixes
  for (const type of types) {
    if (typeof record[type] !== 'string') return null
    prefixes[type] = record[type]
  }
  return prefixes
}

/** Exactly the registered destinations, each one a boolean; null otherwise. */
function destinationsInput(destinations: unknown): Destinations | null {
  if (!destinations || typeof destinations !== 'object' || Array.isArray(destinations)) return null
  const record = destinations as Record<string, unknown>
  const known = defaultRegistry.destinations.map((destination) => destination.id)
  if (Object.keys(record).some((key) => !known.includes(key))) return null
  if (known.some((key) => typeof record[key] !== 'boolean')) return null
  return Object.fromEntries(known.map((key) => [key, record[key] === true]))
}
