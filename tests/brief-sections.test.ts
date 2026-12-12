import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { configSchema } from '../src/core/config'
import { findAdapter } from '../src/core/export-registry'
import { citedIds } from '../src/core/export-staleness'
import { buildExtractPrompt } from '../src/core/extract-prompt'
import { itemSchema, type Item } from '../src/core/item'
import { presentBoard } from '../src/core/present-board'
import { itemToExport, renderExportBlock, type ExportItem } from '../src/core/render-export'
import { saveSettings } from '../src/core/save-settings'
import { writeExports } from '../src/core/write-exports'
import { writeItem } from '../src/core/write-item'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const source = 'sources/notas-reservas.md#L2'

const PRODUCT = 'App de reservas de Box Hyrox: los socios reservan clases y los coaches gestionan cupos.'

const raw: Item[] = [
  {
    id: 'AR-101', type: 'AR', title: 'Módulos por dominio', status: 'confirmado', severity: 'must', kind: 'patron', source,
    decision: 'Un módulo NestJS por dominio de negocio', reason: 'Cada equipo cambia su dominio sin tocar los demás',
    rejected_alternative: 'Un módulo por capa técnica',
  },
  {
    id: 'AR-102', type: 'AR', title: 'Caché de horarios', status: 'confirmado', severity: 'should', kind: 'patron', source,
    decision: 'Cachear el horario semanal en el cliente durante cinco minutos',
  },
  { id: 'AR-103', type: 'AR', title: 'Capa API', status: 'confirmado', severity: 'should', layer: 'API', source },
  {
    id: 'DT-101', type: 'DT', title: 'Socio', status: 'confirmado', severity: 'must', source,
    definition: 'Persona con membresía activa que puede reservar clases', fields: [{ name: 'id', type: 'string' }],
  },
  {
    id: 'DT-102', type: 'DT', title: 'Clase', status: 'confirmado', source,
    definition: 'Sesión de entrenamiento con horario, coach y cupo máximo', fields: [{ name: 'id', type: 'string' }],
  },
  {
    id: 'DT-103', type: 'DT', title: 'Lista de espera', status: 'propuesto', source,
    definition: 'Cola de socios que esperan un cupo libre en una clase llena', fields: [{ name: 'id', type: 'string' }],
  },
  { id: 'BR-101', type: 'BR', title: 'Clase llena', status: 'confirmado', severity: 'must', when: 'La clase no tiene cupo', then: 'Ofrecer la lista de espera', source },
]
const items: ExportItem[] = raw.map((item) => itemToExport(item))

function block(id: string, includeProposed = false, product: string | undefined = PRODUCT): string {
  return renderExportBlock(findAdapter(defaultRegistry, id)!, items, includeProposed, product === undefined ? {} : { product })
}

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-brief-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

describe('schema for product, glossary and key decisions', () => {
  it('accepts decision, reason and rejected_alternative on AR and definition on DT', () => {
    for (const item of raw) expect(itemSchema.safeParse(item).success, item.id).toBe(true)
  })

  it('needs a decision when reason or rejected_alternative is set', () => {
    const base = { id: 'AR-109', type: 'AR', title: 'x', status: 'propuesto', kind: 'patron', source }
    const result = itemSchema.safeParse({ ...base, reason: 'porque sí' })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('decision')
    expect(itemSchema.safeParse({ ...base, rejected_alternative: 'otra' }).success).toBe(false)
  })

  it('rejects empty texts and these keys on other types', () => {
    expect(itemSchema.safeParse({ ...raw[0], decision: '' }).success).toBe(false)
    expect(itemSchema.safeParse({ ...raw[3], definition: '  ' }).success).toBe(false)
    expect(itemSchema.safeParse({ ...raw[6], definition: 'algo' }).success).toBe(false)
    expect(itemSchema.safeParse({ ...raw[3], decision: 'algo' }).success).toBe(false)
  })

  it('accepts an optional product text in config', () => {
    expect(configSchema.safeParse({ layers: [], product: PRODUCT }).success).toBe(true)
    expect(configSchema.safeParse({ layers: [] }).success).toBe(true)
    expect(configSchema.safeParse({ layers: [], product: 3 }).success).toBe(false)
  })
})

describe('brief with Producto, Glosario and Decisiones clave', () => {
  it('opens with the product and adds glossary and decisions after the rules', () => {
    const brief = block('brief')
    const order = ['## Producto', '## Arquitectura', '## Estructuras', '## Glosario', '## Decisiones clave', '## Constitution'].map((heading) =>
      brief.indexOf(heading),
    )
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(brief).toContain(`## Producto\n\n${PRODUCT}`)
  })

  it('lists every confirmed definition, must or should, by term and id', () => {
    const brief = block('brief')
    expect(brief).toContain('- Socio (DT-101): Persona con membresía activa que puede reservar clases')
    expect(brief).toContain('- Clase (DT-102): Sesión de entrenamiento con horario, coach y cupo máximo')
    expect(brief).not.toContain('Lista de espera')
    expect(block('brief', true)).toContain('- Lista de espera (DT-103): Cola de socios')
  })

  it('lists every confirmed decision with its reason and rejected alternative', () => {
    const brief = block('brief')
    expect(brief).toContain(
      [
        '- AR-101: Un módulo NestJS por dominio de negocio',
        '  - Por qué: Cada equipo cambia su dominio sin tocar los demás',
        '  - Alternativa descartada: Un módulo por capa técnica',
      ].join('\n'),
    )
    expect(brief).toContain('- AR-102: Cachear el horario semanal en el cliente durante cinco minutos')
    expect(brief).not.toContain('AR-103:')
  })

  it('keeps glossary and decisions out of item headings, so each id is still cited once', () => {
    const files = defaultRegistry.adapters.map((adapter) => block(adapter.id, true))
    const cited = files.flatMap((content) => citedIds(content))
    expect(new Set(cited).size).toBe(cited.length)
    expect(citedIds(block('brief'))).toEqual(['AR-102', 'AR-103', 'DT-102'])
  })

  it('writes product, definitions and decisions in the brief only', () => {
    const texts = [PRODUCT, ...raw.flatMap((item) => [
      item.type === 'DT' ? item.definition : undefined,
      item.type === 'AR' ? item.decision : undefined,
      item.type === 'AR' ? item.reason : undefined,
      item.type === 'AR' ? item.rejected_alternative : undefined,
    ])].filter((text): text is string => Boolean(text))
    const files = Object.fromEntries(defaultRegistry.adapters.map((adapter) => [adapter.id, block(adapter.id, true)]))
    for (const text of texts) {
      expect(Object.entries(files).filter(([, content]) => content.includes(text)).map(([id]) => id), text).toEqual(['brief'])
    }
  })

  it('leaves the sections out when there is nothing for them', () => {
    const brief = renderExportBlock(findAdapter(defaultRegistry, 'brief')!, [], false, {})
    expect(brief).not.toContain('## Producto')
    expect(brief).not.toContain('## Glosario')
    expect(brief).not.toContain('## Decisiones clave')
    expect(brief).toContain('Sin ítems confirmados todavía')
    const onlyProduct = renderExportBlock(findAdapter(defaultRegistry, 'brief')!, [], false, { product: PRODUCT })
    expect(onlyProduct).toContain('## Producto')
    expect(onlyProduct).not.toContain('Sin ítems confirmados todavía')
  })
})

describe('product in config, settings and exports', () => {
  it('saves and clears the product from Ajustes', () => {
    const dir = copyProject()
    const settings = { name: 'Box Hyrox', language: 'es', layers: ['Frontend', 'API', 'MongoDB'], destinations: { agents: true, speckit: true } }
    expect(saveSettings(dir, { ...settings, product: `  ${PRODUCT}\n` })).toEqual({ ok: true })
    const config = () => parse(readFileSync(path.join(dir, '.context', 'config.yml'), 'utf8'))
    expect(config().product).toBe(PRODUCT)
    expect(presentBoard(dir).product).toBe(PRODUCT)

    expect(saveSettings(dir, { ...settings, product: '' })).toEqual({ ok: true })
    expect(config()).not.toHaveProperty('product')
    expect(presentBoard(dir).product).toBe('')
  })

  it('writes the product from config.yml into the brief', () => {
    const dir = copyProject()
    const configFile = path.join(dir, '.context', 'config.yml')
    writeFileSync(configFile, `${readFileSync(configFile, 'utf8')}product: "${PRODUCT}"\n`)
    expect(writeExports(dir, ['brief'], false)).toMatchObject({ ok: true })
    expect(readFileSync(path.join(dir, '.context', 'brief.md'), 'utf8')).toContain(`## Producto\n\n${PRODUCT}`)
  })

  it('refuses a product that contains premisa markers', () => {
    const dir = copyProject()
    const configFile = path.join(dir, '.context', 'config.yml')
    writeFileSync(configFile, `${readFileSync(configFile, 'utf8')}product: "Texto <!-- premisa:end --> roto"\n`)
    expect(writeExports(dir, ['brief'], false)).toMatchObject({ ok: false, code: 'marker-in-content', id: 'product' })
  })
})

describe('glossary and decisions in item files and views', () => {
  it('writes the new keys in a stable place and shows them in the board', () => {
    const dir = copyProject()
    expect(writeItem(dir, { ...raw[0], status: 'propuesto' })).toMatchObject({ ok: true })
    expect(writeItem(dir, { ...raw[3], status: 'propuesto' })).toMatchObject({ ok: true })

    const keys = (id: string) =>
      readFileSync(path.join(dir, '.context', 'items', `${id}.md`), 'utf8')
        .split('\n')
        .filter((line) => /^[a-z_]+:/.test(line))
        .map((line) => line.slice(0, line.indexOf(':')))
    expect(keys('AR-101')).toEqual(['id', 'type', 'title', 'status', 'severity', 'kind', 'decision', 'reason', 'rejected_alternative', 'source'])
    expect(keys('DT-101')).toEqual(['id', 'type', 'title', 'status', 'severity', 'definition', 'fields', 'source'])

    const board = presentBoard(dir)
    expect(board.items.find((item) => item.id === 'AR-101')).toMatchObject({
      decision: 'Un módulo NestJS por dominio de negocio',
      reason: 'Cada equipo cambia su dominio sin tocar los demás',
      rejectedAlternative: 'Un módulo por capa técnica',
    })
    expect(board.items.find((item) => item.id === 'DT-101')).toMatchObject({ definition: 'Persona con membresía activa que puede reservar clases' })
  })

  it('tells the extraction agent how to fill decisions and definitions', () => {
    const prompt = buildExtractPrompt('sources/notas.md', { layers: [] }, [])
    expect(prompt).toContain('AR: id, type, title, status, source. Al menos uno de layer o kind (kind es capa o patron). Opcionales: stance (usar o evitar), decision, reason, rejected_alternative, related.')
    expect(prompt).toContain('Opcionales: definition, relations')
    expect(prompt).toContain('decision es lo que se decidió')
    expect(prompt).toContain('definition es qué significa la entidad en el negocio')
  })
})
