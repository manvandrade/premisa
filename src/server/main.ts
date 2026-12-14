import { serve } from '@hono/node-server'
import { ensureCurrentFormat } from '../core/migrations'
import { createApp } from './app'
import { listenConfig } from './listen'

const { hostname, port } = listenConfig()
const root = process.env.PREMISA_ROOT ?? process.cwd()
const format = ensureCurrentFormat(root)
if (!format.ok) {
  console.error(format.message)
  process.exit(1)
}
if (format.line) console.log(format.line)

serve({ fetch: createApp(root, { format: format.status }).fetch, hostname, port }, (info) => {
  console.log(`Premisa API http://${hostname}:${info.port}`)
})
