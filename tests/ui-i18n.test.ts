import { describe, expect, it } from 'vitest'
import { uiDictionaries, uiT, type UiMessageKey } from '../src/ui/i18n'
import type { SupportedLanguage } from '../src/core/i18n'

const languages: SupportedLanguage[] = ['es', 'en']

describe('UI i18n dictionaries', () => {
  it('keeps the same keys in es and en, with no empty values', () => {
    const esKeys = Object.keys(uiDictionaries.es).sort()
    const enKeys = Object.keys(uiDictionaries.en).sort()
    expect(enKeys).toEqual(esKeys)
    expect(esKeys.length).toBeGreaterThan(0)

    for (const lang of languages) {
      for (const key of esKeys) {
        const value = uiDictionaries[lang][key as UiMessageKey]
        expect(value.trim().length, `${lang}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('translates review chrome and interpolates placeholders', () => {
    expect(uiT('es', 'review.title')).toBe('Revisión')
    expect(uiT('en', 'review.title')).toBe('Review')
    expect(uiT('es', 'review.position', { position: 2, total: 3 })).toBe('2 de 3')
    expect(uiT('en', 'review.position', { position: 2, total: 3 })).toBe('2 of 3')
    expect(uiT('en', 'settings.language.es')).toBe('Español (es)')
    expect(uiT('en', 'settings.language.en')).toBe('English (en)')
  })

  it('keeps add-form chrome in the selected language', () => {
    expect(uiT('es', 'add.when')).toBe('Situación')
    expect(uiT('es', 'add.then')).toBe('Entonces')
    expect(uiT('es', 'add.kind')).toBe('Clase')
    expect(uiT('es', 'add.command')).toBe('Comando')
    expect(uiT('en', 'add.when')).toBe('When')
    expect(uiT('en', 'add.then')).toBe('Then')
    expect(uiT('en', 'nav.review')).toBe('Review')
    expect(uiT('es', 'nav.review')).toBe('Revisión')
    expect(uiT('es', 'review.errorLine', { line: 4 })).toBe('con error · 4')
    expect(uiT('en', 'review.errorLine', { line: 4 })).toBe('error · 4')
    expect(uiT('es', 'ar.layersList', { layers: 'Tienda, API' })).toBe('capas: [Tienda, API]')
    expect(uiT('en', 'ar.layersList', { layers: 'Tienda, API' })).toBe('layers: [Tienda, API]')
  })

  it('names each agent file by the agent that reads it', () => {
    expect(uiT('es', 'settings.destinations')).toBe('Archivos para agentes')
    expect(uiT('en', 'settings.destinations')).toBe('Agent files')
    expect(uiT('es', 'destination.agents.label')).toBe('Mayoría de los agentes')
    expect(uiT('es', 'destination.agents.file')).toBe('AGENTS.md')
    expect(uiT('es', 'destination.claude.label')).toBe('Claude Code')
    expect(uiT('es', 'destination.claude.file')).toBe('CLAUDE.md')
    expect(uiT('es', 'destination.grok-build.label')).toBe('Grok Build')
    expect(uiT('es', 'destination.grok-build.file')).toBe('.cursor/rules/')
    expect(uiT('es', 'destination.copilot.label')).toBe('Copilot')
    expect(uiT('es', 'destination.copilot.file')).toBe('.github/')
    expect(uiT('es', 'destination.speckit.label')).toBe('Spec Kit')
    expect(uiT('es', 'destination.speckit.file')).toBe('.specify/')
    expect(uiT('en', 'destination.agents.label')).toBe('Most agents')
    expect(uiT('en', 'destination.agents.file')).toBe('AGENTS.md')
    expect(uiT('en', 'destination.claude.label')).toBe('Claude Code')
    expect(uiT('en', 'destination.grok-build.file')).toBe('.cursor/rules/')
    expect(uiT('en', 'destination.copilot.label')).toBe('Copilot')
    expect(uiT('en', 'destination.speckit.file')).toBe('.specify/')
  })
})
