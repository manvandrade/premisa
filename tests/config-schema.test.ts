import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configSchema, loadConfig, resolveLanguage } from '../src/core/index'
import { projectDir, configFile } from '../src/core/paths'

describe('config schema', () => {
  it('keeps layers in the order declared in config.yml', () => {
    const filePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'config.yml')
    const parsed = configSchema.parse(parse(readFileSync(filePath, 'utf8')))

    expect(parsed.layers).toEqual(['Frontend', 'API', 'MongoDB'])
  })

  it('reports a missing file and invalid yaml', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'premisa-config-'))
    const missing = loadConfig(root)
    expect(missing.ok).toBe(false)
    if (missing.ok) return
    expect(missing.message).toContain('Config not found')

    mkdirSync(projectDir(root))
    writeFileSync(configFile(root), 'layers: [\n')
    const invalid = loadConfig(root)
    expect(invalid.ok).toBe(false)
  })

  it('loads a config.yml without language and falls back to en', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'premisa-config-lang-'))
    mkdirSync(projectDir(root))
    writeFileSync(configFile(root), 'format_version: 1\nlayers: []\n')
    const loaded = loadConfig(root)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(loaded.config.language).toBeUndefined()
    expect(resolveLanguage(loaded.config.language)).toBe('en')
  })

  it('accepts language es and en, and ignores an unsupported value', () => {
    expect(configSchema.parse({ layers: [], language: 'es' }).language).toBe('es')
    expect(configSchema.parse({ layers: [], language: 'en' }).language).toBe('en')
    expect(configSchema.parse({ layers: [], language: 'fr' }).language).toBeUndefined()
  })
})
