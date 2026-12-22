import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { loadConfig } from '../core/config'
import { DEFAULT_LANGUAGE, resolveLanguage, t, type SupportedLanguage } from '../core/i18n'
import { ensureCurrentFormat } from '../core/migrations'
import { projectDir } from '../core/paths'
import { createApp } from '../server/app'
import { listenConfig } from '../server/listen'
import { createSessionToken } from '../server/token'

export function missingContextMessage(lang: SupportedLanguage = DEFAULT_LANGUAGE): string {
  return t(lang, 'cli.serve.missingContext')
}

export function portInUseMessage(port: number, lang: SupportedLanguage = DEFAULT_LANGUAGE): string {
  return t(lang, 'cli.serve.portInUse', { port })
}

function projectLanguage(root: string): SupportedLanguage {
  const loaded = loadConfig(root)
  return loaded.ok ? resolveLanguage(loaded.config.language) : DEFAULT_LANGUAGE
}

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

export function servePremisa(dir: string, open: boolean, uiDir: string): ReturnType<typeof serve> | undefined {
  const root = path.resolve(dir)
  if (!existsSync(projectDir(root))) {
    console.error(missingContextMessage())
    process.exitCode = 1
    return
  }
  const lang = projectLanguage(root)
  const format = ensureCurrentFormat(root)
  if (!format.ok) {
    console.error(format.message)
    process.exitCode = 1
    return
  }
  if (format.line) console.log(format.line)

  const { hostname, port } = listenConfig()
  const token = createSessionToken()
  const server = serve(
    { fetch: createApp(root, { format: format.status, uiDir, token }).fetch, hostname, port },
    (info) => {
      const url = `http://${hostname}:${info.port}/?token=${token}`
      console.log(`Premisa ${url}`)
      if (open) openBrowser(url)
    },
  )
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') console.error(portInUseMessage(port, lang))
    else console.error(error.message)
    process.exit(1)
  })
  return server
}
