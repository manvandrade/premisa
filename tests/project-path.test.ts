import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { agentsAdapter } from '../src/core/adapters/agents'
import { defaultRegistry } from '../src/core/adapters'
import { createExportRegistry, type ExportAdapter } from '../src/core/export-registry'
import { isAllowedProjectWrite, resolveContainedPath } from '../src/core/project-path'
import { sourcesDir } from '../src/core/paths'
import { confirmItem } from '../src/core/write-item'
import { writeExports } from '../src/core/write-exports'
import { createApp } from './helpers/api-app'
import { copyProject } from './helpers/fixtures'

function outsideFile(name: string): string {
  return path.join(mkdtempSync(path.join(tmpdir(), 'premisa-out-')), name)
}

function registryWith(relativePath: string) {
  const adapter: ExportAdapter = { ...agentsAdapter, id: 'evil', destination: 'evil', path: relativePath }
  return createExportRegistry({
    destinations: [...defaultRegistry.destinations, { id: 'evil', label: 'Evil', detail: 'no' }],
    adapters: [...defaultRegistry.adapters, adapter],
  })
}

describe('shipped write targets', () => {
  it('stays inside .premisa, the Spec Kit constitution, AGENTS.md and CLAUDE.md', () => {
    expect(defaultRegistry.adapters.map((adapter) => adapter.path)).toEqual([
      'AGENTS.md',
      'CLAUDE.md',
      '.specify/memory/constitution.md',
      '.premisa/brief.md',
    ])
    for (const adapter of defaultRegistry.adapters) expect(isAllowedProjectWrite(adapter.path)).toBe(true)
    expect(isAllowedProjectWrite('NOTES.md')).toBe(false)
    expect(isAllowedProjectWrite('../AGENTS.md')).toBe(false)
    expect(isAllowedProjectWrite('.cursor/rules/premisa.mdc')).toBe(true)
    expect(isAllowedProjectWrite('.cursor/rules/premisa-src-tienda.mdc')).toBe(true)
    expect(isAllowedProjectWrite('.cursor/rules/nested/premisa-src-tienda.mdc')).toBe(false)
    expect(isAllowedProjectWrite('.cursor/rules/other.mdc')).toBe(false)
    expect(isAllowedProjectWrite('.github/copilot-instructions.md')).toBe(true)
    expect(isAllowedProjectWrite('.github/instructions/premisa-src-tienda.instructions.md')).toBe(true)
    expect(isAllowedProjectWrite('.github/instructions/other.instructions.md')).toBe(false)
    expect(isAllowedProjectWrite('.github/instructions/nested/premisa-src-tienda.instructions.md')).toBe(false)
  })
})

describe('writes that leave the project', () => {
  it('rejects a path with ..', () => {
    const dir = copyProject()
    const relative = path.join('..', `premisa-dotdot-${process.pid}.md`)
    const escaped = path.resolve(dir, relative)
    expect(resolveContainedPath(dir, relative).ok).toBe(false)
    expect(resolveContainedPath(dir, `foo/../../${path.basename(escaped)}`).ok).toBe(false)

    const result = writeExports(dir, ['evil'], false, registryWith(relative))
    expect(result).toMatchObject({ ok: false, code: 'escaped-path' })
    expect(existsSync(escaped)).toBe(false)
  })

  it('rejects an absolute path', () => {
    const dir = copyProject()
    const absolute = outsideFile(`premisa-abs-${process.pid}.md`)
    expect(resolveContainedPath(dir, absolute).ok).toBe(false)
    expect(resolveContainedPath(dir, path.join(dir, 'AGENTS.md')).ok).toBe(false)

    const result = writeExports(dir, ['evil'], false, registryWith(absolute))
    expect(result).toMatchObject({ ok: false, code: 'escaped-path' })
    expect(existsSync(absolute)).toBe(false)
  })

  it('rejects a symlink that leaves the project', async () => {
    const dir = copyProject()
    const outside = outsideFile('AGENTS.md')
    writeFileSync(outside, 'original')
    symlinkSync(outside, path.join(dir, 'AGENTS.md'))

    const generated = writeExports(dir, ['agents'], false)
    expect(generated).toMatchObject({ ok: false, code: 'escaped-path' })
    expect(readFileSync(outside, 'utf8')).toBe('original')

    const itemOutside = outsideFile('DT-002.md')
    const item = path.join(dir, '.premisa', 'items', 'DT-002.md')
    renameSync(item, itemOutside)
    symlinkSync(itemOutside, item)
    const before = readFileSync(itemOutside)
    expect(confirmItem(dir, 'DT-002')).toMatchObject({ ok: false, code: 'invalid-file' })
    expect(readFileSync(itemOutside).equals(before)).toBe(true)

    const sourcesOutside = mkdtempSync(path.join(tmpdir(), 'premisa-sources-'))
    const sources = sourcesDir(dir)
    renameSync(sources, `${sources}-kept`)
    symlinkSync(sourcesOutside, sources)
    const response = await createApp(dir).request('/api/sources', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Nota nueva', content: 'hola' }),
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'escaped-path' })
    expect(readdirSync(sourcesOutside)).toEqual([])
  })
})
