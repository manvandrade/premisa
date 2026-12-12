import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  defaultRegistry,
  findAdapter,
  mergePremisaBlock as mergeAgentsMd,
  validateItemFile,
  writeExports,
  type MergeBlockResult,
} from '../src/core/index'
import { itemToExport, renderExportBlock } from '../src/core/render-export'

type AgentsEntry = { item: Parameters<typeof itemToExport>[0]; body: string }

const agentsAdapter = findAdapter(defaultRegistry, 'agents')!

function renderAgentsBlock(entries: readonly AgentsEntry[]): string {
  return renderExportBlock(agentsAdapter, entries.map((entry) => itemToExport(entry.item, entry.body)), false, {})
}

/** What writeExports puts in a new AGENTS.md: the file heading, then the block. */
function newAgentsFile(entries: readonly AgentsEntry[]): string {
  return `# ${agentsAdapter.fileTitle}\n\n${renderAgentsBlock(entries)}`
}

function exportAgents(dir: string) {
  return writeExports(dir, ['agents'], false)
}

function mergedContent(result: MergeBlockResult): string {
  if (!result.ok) throw new Error(result.code)
  return result.content
}

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = 'src/cli/index.ts'

const EMPTY_AGENTS_BLOCK = `<!-- premisa:start -->
<!-- ítems: ninguno -->

Contexto de producto y reglas de negocio: ver \`.context/brief.md\`

Sin ítems confirmados todavía

<!-- premisa:end -->
`

function fixtureEntries(): AgentsEntry[] {
  const dir = path.join(fixtures, 'test-project', '.context', 'items')
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .flatMap((name) => {
      const parsed = validateItemFile(path.join(dir, name))
      return parsed.ok ? [{ item: parsed.item, body: parsed.body }] : []
    })
}

function copyProject(name = 'test-project'): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-export-')), 'project')
  cpSync(path.join(fixtures, name), dir, { recursive: true })
  const invalidItem = path.join(dir, '.context', 'items', 'HR-004.md')
  if (existsSync(invalidItem)) rmSync(invalidItem)
  return dir
}

function agentsFile(dir: string): string {
  return path.join(dir, 'AGENTS.md')
}

function premisa(args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', cli, ...args], {
    cwd: repo,
    encoding: 'utf8',
    timeout: 30_000,
  })
}

describe('agents adapter block', () => {
  it('arma el bloque de test-project con la línea al brief y los HR confirmados', () => {
    const block = renderAgentsBlock(fixtureEntries())
    expect(block.startsWith('<!-- premisa:start -->\n<!-- ítems: HR-001, HR-002, HR-003 -->\n\nContexto de producto y reglas de negocio: ver `.context/brief.md`\n\n## Calidad')).toBe(true)
    expect(block).not.toContain('## Arquitectura')
    expect(block).toContain('### HR-001 Lint sin errores')
    expect(block).toContain('- Comando: `pnpm lint`')
    expect(block).not.toMatch(/^- type:/m)
    expect(block).not.toMatch(/^- status:/m)
  })

  it('deja fuera BR, AR y DT, también el DT propuesto', () => {
    const block = renderAgentsBlock(fixtureEntries())
    expect(block).not.toContain('AR-001')
    expect(block).not.toContain('BR-003')
    expect(block).not.toContain('DT-001')
    expect(block).not.toContain('DT-003')
  })

  it('escribe la línea al brief y la línea vacía cuando no hay HR confirmados', () => {
    expect(renderAgentsBlock([])).toBe(EMPTY_AGENTS_BLOCK)
  })
})

describe('mergePremisaBlock', () => {
  const block = EMPTY_AGENTS_BLOCK

  it('crea el bloque cuando el archivo no existe o está vacío', () => {
    expect(mergeAgentsMd(null, block)).toEqual({ ok: true, content: block })
    expect(mergeAgentsMd('', block)).toEqual({ ok: true, content: block })
  })

  it('agrega el bloque al final y respeta un archivo sin salto final', () => {
    expect(mergedContent(mergeAgentsMd('Notas del equipo', block))).toBe(`Notas del equipo\n\n${block}`)
    expect(mergedContent(mergeAgentsMd('Notas del equipo\n', block))).toBe(`Notas del equipo\n\n${block}`)
  })

  it('sustituye solo el tramo entre marcadores', () => {
    const existing = 'Antes\n<!-- premisa:start -->\nviejo\n<!-- premisa:end -->\nDespués'
    expect(mergeAgentsMd(existing, block)).toEqual({ ok: true, content: `Antes\n${block}Después` })
  })

  it('no toma como marcador una mención en la misma línea', () => {
    const existing = 'No borres <!-- premisa:start --> ni el código `<!-- premisa:end -->`.\n'
    const merged = mergeAgentsMd(existing, block)
    expect(merged).toEqual({ ok: true, content: `${existing}\n${block}` })
  })

  it('acepta el marcador con espacios alrededor y conserva el texto exterior', () => {
    const existing = 'keep\n  <!-- premisa:start -->  \nviejo\n<!-- premisa:end -->\n'
    expect(mergedContent(mergeAgentsMd(existing, block))).toBe(`keep\n${block}`)
  })

  it('inserta el bloque en CRLF cuando el archivo ya usa CRLF', () => {
    const existing = 'Antes del bloque\r\nSigue\r\n'
    const crlf = block.replace(/\n/g, '\r\n')
    expect(mergedContent(mergeAgentsMd(existing, block))).toBe(`${existing}\r\n${crlf}`)
  })

  it('rechaza un marcador solo, duplicados o el orden invertido', () => {
    const samples = [
      '<!-- premisa:start -->\nsolo\n',
      '<!-- premisa:end -->\nsolo\n',
      '<!-- premisa:start -->\nuno\n<!-- premisa:start -->\n<!-- premisa:end -->\n',
      '<!-- premisa:end -->\n<!-- premisa:start -->\n',
    ]
    for (const sample of samples) {
      expect(mergeAgentsMd(sample, block)).toEqual({ ok: false, code: 'invalid-markers' })
    }
  })
})

describe('writeExports agents', () => {
  it('escribe los HR confirmados y la segunda vez no toca el archivo', () => {
    const dir = copyProject()
    const file = agentsFile(dir)
    const first = exportAgents(dir)
    expect(first).toEqual({ ok: true, written: ['agents'] })
    const written = readFileSync(file, 'utf8')
    expect(written).toBe(newAgentsFile(fixtureEntries()))
    const stamp = statSync(file).mtimeMs
    expect(exportAgents(dir)).toEqual({ ok: true, written: [] })
    expect(readFileSync(file, 'utf8')).toBe(written)
    expect(statSync(file).mtimeMs).toBe(stamp)
  })

  it('conserva el texto exterior en CRLF', () => {
    const dir = copyProject()
    const file = agentsFile(dir)
    const exterior = 'Antes del bloque\r\nSigue\r\n'
    writeFileSync(file, exterior)
    const result = exportAgents(dir)
    expect(result).toEqual({ ok: true, written: ['agents'] })
    const written = readFileSync(file, 'utf8')
    expect(written.startsWith(`${exterior}\r\n`)).toBe(true)
    expect(written.replace(/\r\n/g, '')).not.toContain('\n')
    expect(written).toContain('HR-003')
    expect(written).not.toContain('AR-005')
  })

  it('no modifica una mención en prosa y exporta igual', () => {
    const dir = copyProject()
    const file = agentsFile(dir)
    const mention = 'No borres <!-- premisa:start --> ni el código `<!-- premisa:end -->`.'
    writeFileSync(file, mention)
    const result = exportAgents(dir)
    expect(result).toEqual({ ok: true, written: ['agents'] })
    const written = readFileSync(file, 'utf8')
    expect(written.startsWith(`${mention}\n\n`)).toBe(true)
    expect(written).toContain('### HR-003')
  })

  it('no escribe si los marcadores son inválidos', () => {
    const dir = copyProject()
    const file = agentsFile(dir)
    const original = '<!-- premisa:start -->\nviejo\n'
    writeFileSync(file, original)
    expect(exportAgents(dir)).toMatchObject({ ok: false, code: 'invalid-markers', file: 'agents' })
    expect(readFileSync(file, 'utf8')).toBe(original)
  })

  it('no escribe si un ítem confirmado trae un marcador en el cuerpo', () => {
    const dir = copyProject()
    const file = path.join(dir, '.context', 'items', 'AR-005.md')
    writeFileSync(file, `${readFileSync(file, 'utf8')}<!-- premisa:end -->\n`)
    const agents = agentsFile(dir)
    writeFileSync(agents, 'no tocar\n')
    expect(exportAgents(dir)).toMatchObject({
      ok: false,
      code: 'marker-in-content',
      id: 'AR-005',
      itemFile: file,
    })
    expect(readFileSync(agents, 'utf8')).toBe('no tocar\n')
  })

  it('exporta aunque un ítem propuesto mencione un marcador', () => {
    const dir = copyProject()
    const proposed = path.join(dir, '.context', 'items', 'DT-003.md')
    writeFileSync(proposed, `${readFileSync(proposed, 'utf8')}<!-- premisa:start -->\n`)
    const result = exportAgents(dir)
    expect(result).toEqual({ ok: true, written: ['agents'] })
    expect(readFileSync(agentsFile(dir), 'utf8')).not.toContain('DT-003')
  })
})

describe('premisa export <target>', () => {
  it('no escribe si un ítem está mal formado y reporta archivo y línea', () => {
    const dir = copyProject()
    const broken = path.join(dir, '.context', 'items', 'BR-099.md')
    writeFileSync(broken, 'esto no es un ítem\n')
    const result = premisa(['export', 'agents', dir])
    expect(result.status).toBe(1)
    expect(result.stdout).toContain(broken)
    expect(result.stdout).toMatch(/:\d+:/)
    expect(existsSync(agentsFile(dir))).toBe(false)
  }, 60_000)

  it('exporta cualquier archivo del registro y rechaza uno desconocido', () => {
    const dir = copyProject()
    const brief = premisa(['export', 'brief', dir])
    expect(brief.status).toBe(0)
    expect(brief.stdout).toContain(path.join(dir, '.context', 'brief.md'))
    expect(readFileSync(path.join(dir, '.context', 'brief.md'), 'utf8')).toContain('### BR-003 ')

    const unknown = premisa(['export', 'notes', dir])
    expect(unknown.status).toBe(1)
    expect(unknown.stdout).toContain('unknown-export notes')
  }, 60_000)

  it('init y check salen 0, el export crea el bloque vacío y la segunda vez no cambia', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'premisa-export-cli-'))
    const init = premisa(['init', dir])
    expect(init.status).toBe(0)
    const check = premisa(['check', dir])
    expect(check.status).toBe(0)

    const exported = premisa(['export', 'agents', dir])
    expect(exported.status).toBe(0)
    const file = agentsFile(dir)
    const written = readFileSync(file, 'utf8')
    expect(written).toContain('Sin ítems confirmados todavía')
    expect(exported.stdout).toContain(file)
    expect(exported.stdout).toContain('0 ítems')

    const again = premisa(['export', 'agents', dir])
    expect(again.status).toBe(0)
    expect(again.stdout).toContain('AGENTS.md sin cambios')
    expect(readFileSync(file, 'utf8')).toBe(written)
  }, 60_000)

  it('sale 1 en un proyecto roto y no crea AGENTS.md', () => {
    const dir = copyProject('broken/dangling-related')
    const file = agentsFile(dir)
    const result = premisa(['export', 'agents', dir])
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('broken-ref')
    expect(result.stdout).toMatch(/:\d+:/)
    expect(() => readFileSync(file, 'utf8')).toThrow()
  }, 60_000)

  it('imprime invalid-markers y marker-in-content', () => {
    const invalidDir = copyProject()
    const invalidFile = agentsFile(invalidDir)
    writeFileSync(invalidFile, '<!-- premisa:end -->\n')
    const invalid = premisa(['export', 'agents', invalidDir])
    expect(invalid.status).toBe(1)
    expect(invalid.stdout).toContain('invalid-markers')
    expect(readFileSync(invalidFile, 'utf8')).toBe('<!-- premisa:end -->\n')

    const markedDir = copyProject()
    const item = path.join(markedDir, '.context', 'items', 'AR-005.md')
    writeFileSync(item, `${readFileSync(item, 'utf8')}<!-- premisa:start -->\n`)
    const marked = premisa(['export', 'agents', markedDir])
    expect(marked.status).toBe(1)
    expect(marked.stdout).toContain('marker-in-content')
    expect(marked.stdout).toContain('AR-005')
    expect(marked.stdout).toContain(item)
    expect(() => readFileSync(agentsFile(markedDir), 'utf8')).toThrow()
  }, 60_000)
})
