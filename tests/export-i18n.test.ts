import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { presentBoard } from '../src/core/present-board'
import { headerIds, itemToExport, renderExportBlock, renderItem, type ExportItem } from '../src/core/render-export'
import { writeExports } from '../src/core/write-exports'
import { briefFile, configFile } from '../src/core/paths'
import { defaultRegistry } from '../src/core/adapters'
import { findAdapter } from '../src/core/export-registry'
import { copyProject } from './helpers/fixtures'
import { loadContext } from '../src/core/load-context'

const SPANISH_LABELS = [
  'Instrucciones para agentes',
  'Contexto de producto y reglas de negocio',
  'Reglas obligatorias de negocio, arquitectura y datos',
  'Contexto recomendado, producto, glosario y decisiones',
  'Reglas recomendadas, producto, glosario y decisiones',
  '## Calidad',
  '## Negocio',
  '## Arquitectura',
  '## Estructuras',
  '## Producto',
  '## Glosario',
  '## Decisiones clave',
  '- Si:',
  '- Entonces:',
  '- Aplica a:',
  '- Relacionados:',
  '- origen:',
  '- Capa:',
  '- Campos:',
  '- Relaciones:',
  '- Comando:',
  '- Cuando:',
  'Por qué:',
  'Alternativa descartada:',
  '- Severidad:',
  'Sin ítems confirmados todavía',
  '- kind: capa',
  '- kind: patron',
  '- stance: evitar',
]

function setLanguage(dir: string, language: 'es' | 'en' | undefined): void {
  const file = configFile(dir)
  const current = readFileSync(file, 'utf8')
  const next =
    language === undefined
      ? current.replace(/^language:.*\n/m, '')
      : current.replace(/^language:.*$/m, `language: ${language}`)
  writeFileSync(file, next)
}

function exportAll(dir: string): void {
  expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toMatchObject({ ok: true })
}

function exportedFiles(dir: string): { agents: string; brief: string; constitution: string } {
  return {
    agents: readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'),
    brief: readFileSync(briefFile(dir), 'utf8'),
    constitution: readFileSync(path.join(dir, '.specify', 'memory', 'constitution.md'), 'utf8'),
  }
}

function joined(files: { agents: string; brief: string; constitution: string }): string {
  return `${files.agents}\n${files.brief}\n${files.constitution}`
}

describe('export language', () => {
  it('writes AGENTS.md, the brief and the constitution in English when language is en', () => {
    const dir = copyProject()
    setLanguage(dir, 'en')
    exportAll(dir)
    const files = exportedFiles(dir)
    const text = joined(files)

    expect(files.agents.startsWith('# Agent instructions\n')).toBe(true)
    expect(files.agents).toContain('Required business, architecture and data rules: see `.specify/memory/constitution.md`')
    expect(files.agents).toContain('Recommended context, product, glossary and decisions: see `.premisa/brief.md`')
    expect(files.agents).not.toContain('Product and business context: see `.premisa/brief.md`')
    expect(files.agents).toContain('## Quality')
    expect(files.agents).toContain('- Command: `npm test`')
    expect(files.agents).toContain('- When: commit')
    expect(files.agents).toContain('- source: sources/notas-devoluciones.md#L27')

    expect(files.constitution).toContain('## Business')
    expect(files.constitution).toContain('## Architecture')
    expect(files.constitution).toContain('## Data structures')
    expect(files.constitution).toContain('- If: Pasaron más de 30 días desde la entrega')
    expect(files.constitution).toContain('- Then: Rechazar la devolución')
    expect(files.constitution).toContain('- Related: DT-001')
    expect(files.constitution).toContain('- Layer: API')
    expect(files.constitution).toContain('- kind: layer')
    expect(files.constitution).toContain('- kind: pattern')
    expect(files.constitution).toContain('- stance: avoid')
    expect(files.constitution).toContain('- Fields:')
    expect(files.constitution).toContain('- Relations: DT-002 (1-N)')
    expect(files.constitution).toContain('Recommended rules, product, glossary and decisions: see `.premisa/brief.md`')

    expect(files.brief).toContain('## Product')
    expect(files.brief).toContain('## Glossary')
    expect(files.brief).toContain('## Key decisions')
    expect(files.brief).toContain('## Architecture')
    expect(files.brief).toContain('### AR-002 ')
    expect(files.brief).toContain('- Severity: Recommended')
    expect(files.brief).not.toContain('### BR-001 ')
    expect(files.brief).toContain('  - Why:')
    expect(files.brief).toContain('  - Rejected alternative:')
    expect(files.brief).not.toContain('not repeated here')

    for (const label of SPANISH_LABELS) {
      expect(text, label).not.toContain(label)
    }
    expect(text).toContain('<!-- ítems:')
    expect(text).not.toContain('<!-- items:')
    expect(text).not.toContain('<!-- ítems: ninguno -->')
  })

  it('keeps the current Spanish labels when language is es or missing', () => {
    for (const language of ['es', undefined] as const) {
      const dir = copyProject()
      setLanguage(dir, language)
      exportAll(dir)
      const files = exportedFiles(dir)
      const text = joined(files)

      expect(files.agents.startsWith('# Instrucciones para agentes\n')).toBe(true)
      expect(files.agents).toContain('Reglas obligatorias de negocio, arquitectura y datos: ver `.specify/memory/constitution.md`')
      expect(files.agents).toContain('Contexto recomendado, producto, glosario y decisiones: ver `.premisa/brief.md`')
      expect(files.agents).not.toContain('Contexto de producto y reglas de negocio: ver `.premisa/brief.md`')
      expect(files.agents).toContain('## Calidad')
      expect(files.constitution).toContain('- Entonces: Rechazar la devolución')
      expect(files.constitution).toContain('- Relacionados: DT-001')
      expect(files.constitution).toContain('- origen: sources/notas-devoluciones.md#L8')
      expect(files.constitution).toContain('- kind: capa')
      expect(files.constitution).toContain('Reglas recomendadas, producto, glosario y decisiones: ver `.premisa/brief.md`')
      expect(text).toContain('<!-- ítems:')
      expect(files.brief).toContain('### AR-002 ')
      expect(files.brief).toContain('- Severidad: Recomendada')
      expect(files.brief).not.toContain('### BR-001 ')
      expect(files.brief).not.toContain('no se repiten aquí')
    }
  })

  it('translates HR when values such as tarea in English', () => {
    const item: ExportItem = {
      id: 'HR-010',
      type: 'HR',
      status: 'confirmado',
      severity: 'must',
      title: 'Lint',
      source: 'sources/hr.md#L1',
      body: '',
      command: 'npm run lint',
      when: 'tarea',
    }
    expect(renderItem(item, 'es').join('\n')).toContain('- Cuando: tarea')
    expect(renderItem(item, 'en').join('\n')).toContain('- When: task')
  })

  it('keeps the items marker prefix and translates the empty id list', () => {
    const items = loadContext(copyProject()).items.map((entry) => itemToExport(entry.item, entry.body))
    const agents = findAdapter(defaultRegistry, 'agents')!
    expect(renderExportBlock(agents, items, false, { language: 'es' }).split('\n')[1]).toBe('<!-- ítems: HR-001 -->')
    expect(renderExportBlock(agents, items, false, { language: 'en' }).split('\n')[1]).toBe('<!-- ítems: HR-001 -->')
    expect(renderExportBlock(agents, [], false, { language: 'es' }).split('\n')[1]).toBe('<!-- ítems: ninguno -->')
    expect(renderExportBlock(agents, [], false, { language: 'en' }).split('\n')[1]).toBe('<!-- ítems: none -->')
    expect(headerIds(renderExportBlock(agents, [], false, { language: 'en' }))).toEqual([])
    expect(headerIds('<!-- premisa:start -->\n<!-- ítems: ninguno -->\n<!-- premisa:end -->\n')).toEqual([])
  })
})

describe('export staleness in both languages', () => {
  it('marks files current after export and stale after a language change, in es and en', () => {
    for (const language of ['es', 'en'] as const) {
      const dir = copyProject()
      setLanguage(dir, language)
      exportAll(dir)
      expect(presentBoard(dir).exports.stale, language).toBe(false)
      expect(presentBoard(dir).exportLanguage).toBe(language)

      const next = language === 'es' ? 'en' : 'es'
      setLanguage(dir, next)
      const stale = presentBoard(dir)
      expect(stale.exports.stale, `${language}->${next}`).toBe(true)
      expect(stale.exports.byDoc.agents?.stale).toBe(true)
      expect(stale.exports.byDoc.brief?.stale).toBe(true)
      expect(stale.exports.byDoc.constitution?.stale).toBe(true)

      exportAll(dir)
      expect(presentBoard(dir).exports.stale, next).toBe(false)
    }
  })
})
