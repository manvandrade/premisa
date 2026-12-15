import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_PORT } from './listen'
import { createSessionToken } from './token'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const port = process.env.PREMISA_PORT ?? String(DEFAULT_PORT)
const contextRoot = path.resolve(process.argv[2] ?? process.env.PREMISA_ROOT ?? process.cwd())
const sessionToken = process.env.PREMISA_TOKEN && process.env.PREMISA_TOKEN.length > 0 ? process.env.PREMISA_TOKEN : createSessionToken()
const env = { ...process.env, PREMISA_PORT: port, PREMISA_ROOT: contextRoot, PREMISA_TOKEN: sessionToken }

const children: ChildProcess[] = []
let shuttingDown = false

function bin(name: string): string {
  return path.join(packageRoot, 'node_modules', '.bin', name)
}

function shutdown(code: number): void {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
  }
  const timer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }
    process.exit(code)
  }, 1000)
  const finish = () => {
    if (children.every((child) => child.exitCode !== null || child.signalCode !== null)) {
      clearTimeout(timer)
      process.exit(code)
    }
  }
  for (const child of children) child.on('exit', finish)
  finish()
}

function start(command: string, args: string[]): void {
  const child = spawn(command, args, { cwd: packageRoot, env, stdio: 'inherit', detached: true })
  children.push(child)
  child.on('exit', (code) => {
    if (shuttingDown) return
    shutdown(code === 0 || code === null ? 1 : code)
  })
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

start(bin('tsx'), [path.join(packageRoot, 'src/server/main.ts')])
start(bin('vite'), [])
