import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from '../src/ui/lib/api'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the body on 201', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(201, { name: 'notas.md', path: 'sources/notas.md' })),
    )

    await expect(apiFetch('/api/sources', { method: 'POST' })).resolves.toEqual({
      name: 'notas.md',
      path: 'sources/notas.md',
    })
  })

  it('throws status and message on 409', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(409, { code: 'already-exists', message: 'Source notas.md already exists' }),
      ),
    )

    const error = await apiFetch('/api/sources').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, message: 'Source notas.md already exists' })
  })

  it('throws status and message on 400', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(400, { code: 'invalid-name', message: 'Invalid source name' })),
    )

    const error = await apiFetch('/api/sources').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'invalid-name', message: 'Invalid source name' })
  })

  it('uses the status text when the body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 502, statusText: 'Bad Gateway' })),
    )

    const error = await apiFetch('/api/board').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 502, message: 'Bad Gateway', code: undefined })
  })
})
