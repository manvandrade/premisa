import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { missingContextMessage, portInUseMessage, servePremisa } from '../src/cli/serve'
import { itemFile } from '../src/core/paths'
import { addInvalidWhen, copyProject } from './helpers/fixtures'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('startup messages', () => {
  it('explains a project without .premisa and suggests premisa init or premisa demo', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'premisa-empty-'))
    const errors: string[] = []
    vi.spyOn(console, 'error').mockImplementation((message?: unknown) => {
      errors.push(String(message))
    })
    const previous = process.exitCode
    try {
      expect(servePremisa(dir, false, dir)).toBeUndefined()
      expect(errors).toEqual([missingContextMessage()])
      expect(missingContextMessage()).toContain('premisa init')
      expect(missingContextMessage()).toContain('premisa demo')
      expect(process.exitCode).toBe(1)
    } finally {
      process.exitCode = previous
    }
  })

  it('starts with a broken item and the API reports the file and line', async () => {
    const dir = copyProject()
    addInvalidWhen(dir)
    const port = await freePort()
    const previousPort = process.env.PREMISA_PORT
    process.env.PREMISA_PORT = String(port)
    const logs: string[] = []
    const errors: string[] = []
    vi.spyOn(console, 'log').mockImplementation((message?: unknown) => {
      logs.push(String(message))
    })
    vi.spyOn(console, 'error').mockImplementation((message?: unknown) => {
      errors.push(String(message))
    })
    const server = servePremisa(dir, false, dir)
    try {
      expect(server).toBeDefined()
      await vi.waitFor(() => {
        expect(logs.some((line) => line.includes('?token='))).toBe(true)
      })
      const line = logs.find((entry) => entry.startsWith('Premisa http://')) ?? ''
      const url = new URL(line.replace(/^Premisa\s+/, ''))
      const token = url.searchParams.get('token') ?? ''
      expect(token.length).toBeGreaterThan(0)
      expect(logs.filter((entry) => entry.includes(token))).toEqual([line])
      expect(errors.join('\n')).not.toContain(token)
      expect(treeHas(dir, token)).toBe(false)

      const denied = await fetch(`http://127.0.0.1:${port}/api/items`)
      expect(denied.status).toBe(401)

      const response = await fetch(`http://127.0.0.1:${port}/api/items`, { headers: { 'X-Premisa-Token': token } })
      expect(response.status).toBe(200)
      const body = (await response.json()) as { issues: Array<{ file: string; line: number }> }
      expect(body.issues).toEqual(
        expect.arrayContaining([expect.objectContaining({ file: itemFile(dir, 'HR-004'), line: 4 })]),
      )

      const board = await fetch(`http://127.0.0.1:${port}/api/board`, { headers: { 'X-Premisa-Token': token } })
      expect(board.status).toBe(200)
      const view = (await board.json()) as { issues: Array<{ file: string; line: number }> }
      expect(view.issues).toEqual(
        expect.arrayContaining([expect.objectContaining({ file: itemFile(dir, 'HR-004'), line: 4 })]),
      )
    } finally {
      if (previousPort === undefined) delete process.env.PREMISA_PORT
      else process.env.PREMISA_PORT = previousPort
      await new Promise<void>((resolve) => server?.close(() => resolve()))
    }
  })

  it('names the busy port and how to change it with PREMISA_PORT', async () => {
    const port = await freePort()
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', () => resolve()))
    const dir = copyProject()
    const previousPort = process.env.PREMISA_PORT
    process.env.PREMISA_PORT = String(port)
    const errors: string[] = []
    vi.spyOn(console, 'error').mockImplementation((message?: unknown) => {
      errors.push(String(message))
    })
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const server = servePremisa(dir, false, dir)
    try {
      await vi.waitFor(() => {
        expect(errors).toContain(portInUseMessage(port, 'es'))
      })
      expect(portInUseMessage(port, 'es')).toContain(String(port))
      expect(portInUseMessage(port, 'es')).toContain('PREMISA_PORT')
      expect(exit).toHaveBeenCalledWith(1)
    } finally {
      exit.mockRestore()
      if (previousPort === undefined) delete process.env.PREMISA_PORT
      else process.env.PREMISA_PORT = previousPort
      await new Promise<void>((resolve) => blocker.close(() => resolve()))
      await new Promise<void>((resolve) => server?.close(() => resolve()))
    }
  })
})

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        server.close()
        reject(new Error('No port'))
        return
      }
      const { port } = address
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
  })
}

function treeHas(dir: string, needle: string): boolean {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (treeHas(full, needle)) return true
    } else if (entry.isFile() && readFileSync(full).includes(needle)) {
      return true
    }
  }
  return false
}
