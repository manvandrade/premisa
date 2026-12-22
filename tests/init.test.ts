import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configSchema } from '../src/core/index'
import { projectDir, itemsDir, sourcesDir, configFile, gitignoreFile } from '../src/core/paths'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'premisa-init-'))
}

function premisa(command: string, dir: string, extra: string[] = []) {
  return spawnSync(tsx, [cli, command, dir, ...extra], { encoding: 'utf8' })
}

describe('premisa init', () => {
  it('creates a valid context and check exits 0', () => {
    const dir = emptyDir()
    const created = premisa('init', dir)

    expect(created.status).toBe(0)
    expect(existsSync(itemsDir(dir))).toBe(true)
    expect(existsSync(sourcesDir(dir))).toBe(true)

    const config = configSchema.parse(parse(readFileSync(configFile(dir), 'utf8')))
    expect(config.layers).toEqual([])
    expect(config.format_version).toBe(1)
    expect(config.language).toBeUndefined()
    expect(readFileSync(gitignoreFile(dir), 'utf8')).toBe('.backups/\n')

    const checked = premisa('check', dir)
    expect(checked.status).toBe(0)
    expect(checked.stdout).toBe('')
  })

  it('exits 1 and leaves an existing .premisa untouched', () => {
    const dir = emptyDir()
    const contextDir = projectDir(dir)
    mkdirSync(contextDir)
    writeFileSync(path.join(contextDir, 'marker.txt'), 'keep\n')
    const before = readdirSync(contextDir)

    const result = premisa('init', dir)

    expect(result.status).toBe(1)
    expect(result.stdout).toContain('.premisa already exists')
    expect(readdirSync(contextDir)).toEqual(before)
    expect(readFileSync(path.join(contextDir, 'marker.txt'), 'utf8')).toBe('keep\n')
    expect(existsSync(path.join(contextDir, 'items'))).toBe(false)
    expect(existsSync(path.join(contextDir, 'config.yml'))).toBe(false)
  })

  it('warns about .specify and AGENTS.md without importing them', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.specify'))
    writeFileSync(path.join(dir, '.specify', 'memory.txt'), 'speckit\n')
    writeFileSync(path.join(dir, 'AGENTS.md'), '# keep\n')

    const result = premisa('init', dir)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Found .specify/; nothing was imported')
    expect(result.stdout).toContain('Found AGENTS.md; nothing was imported')
    expect(readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')).toBe('# keep\n')
    expect(readFileSync(path.join(dir, '.specify', 'memory.txt'), 'utf8')).toBe('speckit\n')
    expect(readdirSync(itemsDir(dir))).toEqual([])
  })

  it('writes language from --lang es and --lang en', () => {
    for (const language of ['es', 'en'] as const) {
      const dir = emptyDir()
      const created = premisa('init', dir, ['--lang', language, '--destinations', 'agents'])
      expect(created.status, created.stdout + created.stderr).toBe(0)
      const config = configSchema.parse(parse(readFileSync(configFile(dir), 'utf8')))
      expect(config.language).toBe(language)
    }
  })

  it('exits 1 for an unsupported --lang and writes nothing', () => {
    const dir = emptyDir()
    const result = premisa('init', dir, ['--lang', 'fr'])
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('Idioma no soportado: fr')
    expect(existsSync(configFile(dir))).toBe(false)
  })

  it('prints every init --lang en prompt in English, including destination details', () => {
    const dir = emptyDir()
    const result = premisaInitTty(dir, 'en')

    expect(result.status, result.stdout + result.stderr).toBe(0)
    expect(result.stdout).toContain('Which files should premisa generate?')
    expect(result.stdout).toContain('Agent instructions at the repo root and .premisa/brief.md')
    expect(result.stdout).toContain('Makes Claude Code read AGENTS.md')
    expect(result.stdout).toContain('(recommended)')
    expect(result.stdout).toContain('Destinations:')
    expect(result.stdout).not.toMatch(/Instrucciones para agentes|Hace que Claude Code|recomendado|Destinos:|Puedes cambiarlos|Ajustes/)
  })

  it('keeps the current Spanish init prompts with --lang es', () => {
    const dir = emptyDir()
    const result = premisaInitTty(dir, 'es')

    expect(result.status, result.stdout + result.stderr).toBe(0)
    expect(result.stdout).toContain('¿Qué archivos va a generar premisa?')
    expect(result.stdout).toContain('Instrucciones para agentes en la raíz del repo y .premisa/brief.md')
    expect(result.stdout).toContain('Hace que Claude Code lea AGENTS.md')
    expect(result.stdout).toContain('(recomendado)')
    expect(result.stdout).toContain('Destinos:')
  })
})

/** Interactive init needs a TTY; spawnSync pipes are not a terminal. */
function premisaInitTty(dir: string, language: 'es' | 'en') {
  const script = `
import os, pty, select, sys, time
tsx, cli, directory, language = sys.argv[1:5]
pid, fd = pty.fork()
if pid == 0:
    os.execv(tsx, [tsx, cli, 'init', directory, '--lang', language])
output = b''
sent = 0
deadline = time.time() + 8
status = None
while time.time() < deadline:
    ready, _, _ = select.select([fd], [], [], 0.2)
    if fd in ready:
        try:
            chunk = os.read(fd, 1024)
        except OSError:
            chunk = b''
        if chunk:
            output += chunk
            text = output.decode('utf-8', 'replace')
            prompts = text.count('[Y/n]') + text.count('[y/N]')
            while sent < prompts:
                os.write(fd, b'\\n')
                sent += 1
    waited, raw = os.waitpid(pid, os.WNOHANG)
    if waited == pid:
        status = os.waitstatus_to_exitcode(raw)
        while True:
            ready, _, _ = select.select([fd], [], [], 0.05)
            if fd not in ready:
                break
            try:
                chunk = os.read(fd, 1024)
            except OSError:
                break
            if not chunk:
                break
            output += chunk
        break
if status is None:
    os.kill(pid, 9)
    _, raw = os.waitpid(pid, 0)
    status = os.waitstatus_to_exitcode(raw)
sys.stdout.buffer.write(output)
sys.exit(status)
`
  const ran = spawnSync('python3', ['-c', script, tsx, cli, dir, language], { encoding: 'utf8' })
  return { status: ran.status, stdout: ran.stdout, stderr: ran.stderr }
}
