import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configSchema, loadConfig } from '../src/core/index'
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
})
