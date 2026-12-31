import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { destinationsChosen } from '../src/core/export-registry'
import { suggestedDestinations } from '../src/core/suggest-destinations'
import { initContext } from '../src/core/init-context'
import { presentBoard } from '../src/core/present-board'
import { saveDestinations } from '../src/core/save-settings'
import { createApp } from './helpers/api-app'
import { configFile } from '../src/core/paths'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'premisa-onboarding-'))
}

function readConfig(dir: string): Record<string, unknown> {
  return parse(readFileSync(configFile(dir), 'utf8')) as Record<string, unknown>
}

describe('suggested destinations', () => {
  it('suggests AGENTS.md alone in an empty repo', () => {
    expect(suggestedDestinations(emptyDir(), defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
  })

  it('suggests Spec Kit when .specify/ exists', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.specify'))
    expect(suggestedDestinations(dir, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: true })
  })

  it('suggests CLAUDE.md when CLAUDE.md or .claude/ exists', () => {
    const withFile = emptyDir()
    writeFileSync(path.join(withFile, 'CLAUDE.md'), '# mío\n')
    expect(suggestedDestinations(withFile, defaultRegistry).claude).toBe(true)
    const withFolder = emptyDir()
    mkdirSync(path.join(withFolder, '.claude'))
    expect(suggestedDestinations(withFolder, defaultRegistry).claude).toBe(true)
  })

  it('suggests Grok Build when .cursor/ exists', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.cursor'))
    expect(suggestedDestinations(dir, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': true, copilot: false, speckit: false })
  })

  it('suggests Copilot when .github/copilot-instructions.md exists', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.github'))
    writeFileSync(path.join(dir, '.github', 'copilot-instructions.md'), '# Copilot\n')
    expect(suggestedDestinations(dir, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: true, speckit: false })
  })
})

describe('destinations chosen', () => {
  it('counts as chosen only when config.yml lists them', () => {
    expect(destinationsChosen({})).toBe(false)
    expect(destinationsChosen({ destinations: {} })).toBe(false)
    expect(destinationsChosen({ destinations: 'nope' })).toBe(false)
    expect(destinationsChosen({ destinations: { agents: true } })).toBe(true)
    expect(destinationsChosen({ destinations: { agents: false, speckit: false } })).toBe(true)
  })
})

describe('initContext with destinations', () => {
  it('writes the chosen destinations, in destination order', () => {
    const dir = emptyDir()
    expect(initContext(dir, { destinations: { speckit: true, agents: true, claude: false } })).toMatchObject({ ok: true })
    const config = readConfig(dir)
    expect(config.destinations).toEqual({ agents: true, claude: false, speckit: true })
    expect(Object.keys(config.destinations as object)).toEqual(['agents', 'claude', 'speckit'])
  })

  it('leaves them unset when none are given (the UI asks later)', () => {
    const dir = emptyDir()
    expect(initContext(dir)).toMatchObject({ ok: true })
    expect(readConfig(dir).destinations).toBeUndefined()
  })
})

describe('saveDestinations', () => {
  it('stores the choice and keeps the rest of config.yml', () => {
    const dir = emptyDir()
    initContext(dir)
    writeFileSync(configFile(dir), 'name: Box Hyrox\nlayers:\n  - API\n')
    expect(saveDestinations(dir, { agents: true, claude: true, speckit: false })).toEqual({ ok: true })
    const config = readConfig(dir)
    expect(config).toMatchObject({ name: 'Box Hyrox', layers: ['API'] })
    expect(config.destinations).toEqual({ agents: true, claude: true, speckit: false })
  })
})

describe('board', () => {
  it('says whether the destinations were chosen and what the repo suggests', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.specify'))
    initContext(dir)
    const before = presentBoard(dir)
    expect(before.destinationsChosen).toBe(false)
    expect(before.suggestedDestinations).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: true })
    // Until the user chooses, defaults apply: only AGENTS.md is on. Detection stays a suggestion.
    expect(before.destinations).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })

    saveDestinations(dir, { agents: true, claude: false, speckit: false })
    const after = presentBoard(dir)
    expect(after.destinationsChosen).toBe(true)
    expect(after.destinations).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
  })
})

describe('POST /api/destinations', () => {
  it('saves exactly the registered destinations', async () => {
    const dir = emptyDir()
    initContext(dir)
    const app = createApp(dir)
    const response = await app.request('/api/destinations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ destinations: { agents: true, claude: true, 'grok-build': false, copilot: false, speckit: false } }),
    })
    expect(response.status).toBe(200)
    expect(readConfig(dir).destinations).toEqual({ agents: true, claude: true, 'grok-build': false, copilot: false, speckit: false })
  })

  it('rejects unknown or missing destinations', async () => {
    const dir = emptyDir()
    initContext(dir)
    const app = createApp(dir)
    for (const destinations of [{ agents: true, claude: true, 'grok-build': false, copilot: false, speckit: true, cursor: true }, { agents: true }, { agents: 'yes', claude: false, speckit: false }]) {
      const response = await app.request('/api/destinations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ destinations }),
      })
      expect(response.status).toBe(400)
    }
    expect(readConfig(dir).destinations).toBeUndefined()
  })
})

describe('premisa init', () => {
  it('without a terminal, writes the suggested destinations and says so', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.specify'))
    const result = spawnSync(tsx, [cli, 'init', dir], { encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(readConfig(dir).destinations).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: true })
    expect(result.stdout).toContain('Destinations: AGENTS.md, Spec Kit')
  })

  it('takes --destinations as given', () => {
    const dir = emptyDir()
    const result = spawnSync(tsx, [cli, 'init', dir, '--destinations', 'agents,claude'], { encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(readConfig(dir).destinations).toEqual({ agents: true, claude: true, 'grok-build': false, copilot: false, speckit: false })
  })

  it('refuses an unknown destination and creates nothing', () => {
    const dir = emptyDir()
    const result = spawnSync(tsx, [cli, 'init', dir, '--destinations', 'agents,cursor'], { encoding: 'utf8' })
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('unknown-destination cursor')
    expect(() => readConfig(dir)).toThrow()
  })
})
