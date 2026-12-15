import type { Hono } from 'hono'
import { createApp as createPremisaApp } from '../../src/server/app'

type AppOptions = NonNullable<Parameters<typeof createPremisaApp>[1]>

/** Same app the server uses, with the session token added to /api calls unless a test sets the header. */
export function createApp(root: string, options: AppOptions = {}) {
  const token = options.token ?? 'premisa-test-token'
  const app = createPremisaApp(root, { ...options, token })
  const request = app.request.bind(app)
  app.request = ((input: Parameters<Hono['request']>[0], init?: Parameters<Hono['request']>[1]) => {
    const headers = new Headers(init?.headers)
    if (!headers.has('x-premisa-token')) headers.set('x-premisa-token', token)
    return request(input, { ...init, headers })
  }) as Hono['request']
  return app
}
