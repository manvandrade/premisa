import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { cpSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/core/config'
import { loadContext } from '../src/core/load-context'
import { saveSettings } from '../src/core/save-settings'
import { validateItemFile } from '../src/core/validate-item-file'
import { writeItem } from '../src/core/write-item'
import { configFile } from '../src/core/paths'
import { projectFixture } from './helpers/fixtures'

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-settings-')), 'project')
  cpSync(projectFixture, dir, { recursive: true })
  return dir
}

function withPrefixLabels(root: string): void {
  const file = configFile(root)
  writeFileSync(file, `${readFileSync(file, 'utf8')}prefixes:\n  BR: Reglas de negocio\n  HR: Reglas de calidad\n`)
}

describe('saveSettings', () => {
  it('updates the project fields and keeps the prefixes', () => {
    const root = copyProject()
    withPrefixLabels(root)
    const result = saveSettings(root, {
      name: 'Box Hyrox',
      language: 'es',
      layers: ['MongoDB', 'API', 'Frontend'],
      destinations: { speckit: false, agents: true },
    })
    const loaded = loadConfig(root)

    expect(result).toEqual({ ok: true })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.config.name).toBe('Box Hyrox')
    expect(loaded.config.language).toBe('es')
    expect(loaded.config.layers).toEqual(['MongoDB', 'API', 'Frontend'])
    expect(loaded.config.destinations).toEqual({ agents: true, claude: true, speckit: false })
    expect(loaded.config.prefixes).toMatchObject({ BR: 'Reglas de negocio', HR: 'Reglas de calidad' })
  })

  it('stores a custom id prefix and keeps the labels', () => {
    const root = copyProject()
    withPrefixLabels(root)
    const result = saveSettings(root, {
      name: 'Box Hyrox',
      language: 'es',
      layers: ['Frontend'],
      destinations: { speckit: true, agents: true },
      idPrefixes: { BR: 'rn', AR: 'AR', DT: 'DT', HR: 'HR' },
    })
    const loaded = loadConfig(root)

    expect(result).toEqual({ ok: true })
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.config.idPrefixes).toEqual({ BR: 'RN', AR: 'AR', DT: 'DT', HR: 'HR' })
    expect(loaded.config.prefixes).toMatchObject({ BR: 'Reglas de negocio', HR: 'Reglas de calidad' })
  })

  it('writes a new item with the configured prefix and keeps the old ids', () => {
    const root = copyProject()
    saveSettings(root, {
      name: '',
      language: 'es',
      layers: ['Frontend', 'API', 'MongoDB'],
      destinations: { speckit: true, agents: true },
      idPrefixes: { BR: 'RN', AR: 'AR', DT: 'DT', HR: 'HR' },
    })
    const written = writeItem(root, {
      id: 'RN-009',
      type: 'BR',
      title: 'Nueva regla',
      status: 'propuesto',
      when: 'Cuando reserva',
      then: 'Crear la reserva',
      source: 'sources/notas-devoluciones.md#L1',
    })

    expect(written.ok).toBe(true)
    if (!written.ok) return
    expect(validateItemFile(written.file).ok).toBe(true)
    const loaded = loadContext(root)
    expect(loaded.items.some((entry) => entry.item.id === 'BR-001')).toBe(true)
    expect(loaded.items.some((entry) => entry.item.id === 'RN-009' && entry.item.type === 'BR')).toBe(true)
  })

  it('rejects a repeated prefix', () => {
    const root = copyProject()
    const result = saveSettings(root, {
      name: '',
      language: 'es',
      layers: ['API'],
      destinations: { speckit: true, agents: true },
      idPrefixes: { BR: 'RN', AR: 'RN', DT: 'DT', HR: 'HR' },
    })
    expect(result).toEqual({ ok: false, message: 'Invalid prefix' })
  })

  it('rejects a blank layer', () => {
    const root = copyProject()
    expect(saveSettings(root, { name: '', language: 'es', layers: ['API', ' '], destinations: { speckit: true, agents: true } }).ok).toBe(false)
  })

  it('keeps comments, order and an untouched key', () => {
    const root = copyProject()
    const file = configFile(root)
    const original = `# conservar
name: Viejo
language: es
layers:
  - API
note: dejar
prefixes:
  BR: Reglas de negocio
`
    writeFileSync(file, original)

    const result = saveSettings(root, {
      name: 'Box Hyrox',
      language: 'en',
      layers: ['API', 'Frontend'],
      destinations: { speckit: false, agents: true },
    })
    const text = readFileSync(file, 'utf8')

    expect(result).toEqual({ ok: true })
    expect(text).toContain('# conservar')
    expect(text).toContain('note: dejar')
    expect(text.indexOf('# conservar')).toBeLessThan(text.indexOf('name:'))
    expect(text.indexOf('layers:')).toBeLessThan(text.indexOf('note:'))
    expect(text.indexOf('note:')).toBeLessThan(text.indexOf('prefixes:'))
    expect(text).toContain('prefixes:\n  BR: Reglas de negocio\n')
    expect(text).toContain('language: en')
  })

  it('leaves the original file intact when a save fails', () => {
    const root = copyProject()
    const file = configFile(root)
    const original = '# conservar\nlayers:\n  - API\nnote: dejar\n'
    writeFileSync(file, original)

    expect(saveSettings(root, { name: '', language: ' ', layers: ['API'], destinations: { speckit: true, agents: true } }).ok).toBe(false)
    expect(readFileSync(file, 'utf8')).toBe(original)

    chmodSync(path.dirname(file), 0o555)
    try {
      expect(() =>
        saveSettings(root, { name: 'Box Hyrox', language: 'es', layers: ['API'], destinations: { speckit: true, agents: true } }),
      ).toThrow()
      expect(readFileSync(file, 'utf8')).toBe(original)
    } finally {
      chmodSync(path.dirname(file), 0o755)
    }
  })
})

describe('saveSettings destination order', () => {
  it('writes agents first and speckit last in config.yml', () => {
    const root = copyProject()
    saveSettings(root, { name: '', language: 'es', layers: ['API'], destinations: { speckit: true, agents: false } })
    const loaded = loadConfig(root)
    if (!loaded.ok) throw new Error('config did not load')
    const keys = Object.keys(loaded.config.destinations as Record<string, unknown>)
    expect(keys[0]).toBe('agents')
    expect(keys.at(-1)).toBe('speckit')
  })
})
