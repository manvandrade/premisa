import { serve } from '@hono/node-server'
import { createApp } from './app'
import { listenConfig } from './listen'

const { hostname, port } = listenConfig()
const root = process.env.PREMISA_ROOT ?? process.cwd()

serve({ fetch: createApp(root).fetch, hostname, port }, (info) => {
  console.log(`Premisa API http://${hostname}:${info.port}`)
})
