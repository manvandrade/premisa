import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configSchema } from '../src/core/index'

describe('config schema', () => {
  it('keeps layers in the order declared in config.yml', () => {
    const filePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'config.yml')
    const parsed = configSchema.parse(parse(readFileSync(filePath, 'utf8')))

    expect(parsed.layers).toEqual(['Frontend', 'API', 'MongoDB'])
  })
})
