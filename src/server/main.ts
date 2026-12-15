import { serve } from '@hono/node-server'
import { ensureCurrentFormat } from '../core/migrations'
import { createApp } from './app'
import { listenConfig } from './listen'
import { createSessionToken } from './token'

const { hostname, port } = listenConfig()
const root = process.env.PREMISA_ROOT ?? process.cwd()
const format = ensureCurrentFormat(root)
if (!format.ok) {
  console.error(format.message)
  process.exit(1)
}
if (format.line) console.log(format.line)

const fromEnv = process.env.PREMISA_TOKEN
const token = fromEnv && fromEnv.length > 0 ? fromEnv : createSessionToken()

serve({ fetch: createApp(root, { format: format.status, token }).fetch, hostname, port }, (info) => {
  console.log(`Premisa API http://${hostname}:${info.port}/?token=${token}`)
})
