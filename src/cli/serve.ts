import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { ensureCurrentFormat } from '../core/migrations'
import { PROJECT_DIR, projectDir } from '../core/paths'
import { createApp } from '../server/app'
import { listenConfig } from '../server/listen'

/** Open the UI in the system browser. A failure leaves the server running. */
export function openBrowser(url: string): void {
  const command = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url]
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', shell: false })
    child.on('error', () => {})
    child.unref()
  } catch {
    // The server keeps running when the browser cannot be opened.
  }
}

export function servePremisa(dir: string, open: boolean, uiDir: string): void {
  const root = path.resolve(dir)
  if (!existsSync(projectDir(root))) {
    console.log(`No hay ${PROJECT_DIR}/. Corre premisa init`)
    process.exitCode = 1
    return
  }
  const format = ensureCurrentFormat(root)
  if (!format.ok) {
    console.error(format.message)
    process.exitCode = 1
    return
  }
  if (format.line) console.log(format.line)

  const { hostname, port } = listenConfig()
  const server = serve(
    { fetch: createApp(root, { format: format.status, uiDir }).fetch, hostname, port },
    (info) => {
      const url = `http://${hostname}:${info.port}/`
      console.log(`Premisa ${url}`)
      if (open) openBrowser(url)
    },
  )
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') console.error(`El puerto ${port} ya está en uso.`)
    else console.error(error.message)
    process.exit(1)
  })
}
