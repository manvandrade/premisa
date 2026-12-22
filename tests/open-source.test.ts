import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { sourcesDir } from '../src/core/paths'
import { createApp } from './helpers/api-app'
import { copyProject } from './helpers/fixtures'

describe('POST /api/sources/open', () => {
  it('opens an existing source inside the project', async () => {
    const dir = copyProject('premisa-open-source-')
    const opened: string[] = []
    const app = createApp(dir, { openFile: (file) => opened.push(file) })

    const response = await app.request('/api/sources/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: 'sources/notas-devoluciones.md' }),
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ opened: true })
    expect(opened).toEqual([path.join(sourcesDir(dir), 'notas-devoluciones.md')])
  })

  it('refuses a path outside the sources folder', async () => {
    const dir = copyProject('premisa-open-source-')
    const openFile = vi.fn()
    const app = createApp(dir, { openFile })

    const response = await app.request('/api/sources/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: 'sources/../config.yml' }),
    })

    expect(response.status).toBe(400)
    expect(openFile).not.toHaveBeenCalled()
  })

  it('refuses a missing source', async () => {
    const dir = copyProject('premisa-open-source-')
    const openFile = vi.fn()
    const app = createApp(dir, { openFile })

    const response = await app.request('/api/sources/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: 'sources/no-existe.md' }),
    })

    expect(response.status).toBe(404)
    expect(openFile).not.toHaveBeenCalled()
  })
})
