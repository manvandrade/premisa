import { describe, expect, it } from 'vitest'
import {
  destinationDetail,
  dictionaries,
  exportLanguage,
  kindLabel,
  resolveLanguage,
  severityLabelFor,
  stanceLabel,
  statusLabel,
  t,
  whenLabel,
  type MessageKey,
  type SupportedLanguage,
} from '../src/core/index'
import { briefPath } from '../src/core/paths'

const languages: SupportedLanguage[] = ['es', 'en']

describe('i18n dictionaries', () => {
  it('keeps the same keys in es and en, with no empty values', () => {
    const esKeys = Object.keys(dictionaries.es).sort()
    const enKeys = Object.keys(dictionaries.en).sort()
    expect(enKeys).toEqual(esKeys)
    expect(esKeys.length).toBeGreaterThan(0)

    for (const lang of languages) {
      for (const key of esKeys) {
        const value = dictionaries[lang][key as MessageKey]
        expect(value.trim().length, `${lang}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('interpolates simple {name} placeholders', () => {
    expect(t('es', 'cli.lang.invalid', { lang: 'fr' })).toBe('Idioma no soportado: fr. Usa es o en.')
    expect(t('en', 'cli.export.written', { path: 'AGENTS.md', count: 2 })).toBe('AGENTS.md: 2 items')
  })

  it('translates init destination details and keeps the Spanish registry text', () => {
    const brief = briefPath()
    expect(destinationDetail('es', 'agents', 'fallback', brief)).toBe(`Instrucciones para agentes en la raíz del repo y ${brief}`)
    expect(destinationDetail('es', 'claude', 'fallback', brief)).toBe('Hace que Claude Code lea AGENTS.md')
    expect(destinationDetail('en', 'agents', 'fallback', brief)).toBe(`Agent instructions at the repo root and ${brief}`)
    expect(destinationDetail('en', 'claude', 'fallback', brief)).toBe('Makes Claude Code read AGENTS.md')
    expect(destinationDetail('en', 'agents', 'fallback', brief)).not.toMatch(/Instrucciones|raíz/)
  })

  it('labels internal status, kind, stance, severity and when values without changing the stored words', () => {
    expect(statusLabel('es', 'propuesto')).toBe('por revisar')
    expect(statusLabel('es', 'confirmado')).toBe('confirmado')
    expect(statusLabel('en', 'propuesto')).toBe('to review')
    expect(statusLabel('en', 'confirmado')).toBe('confirmed')

    expect(kindLabel('es', 'capa')).toBe('capa')
    expect(kindLabel('es', 'patron')).toBe('patrón')
    expect(kindLabel('en', 'capa')).toBe('layer')
    expect(kindLabel('en', 'patron')).toBe('pattern')

    expect(stanceLabel('es', 'usar')).toBe('usar')
    expect(stanceLabel('es', 'evitar')).toBe('evitar')
    expect(stanceLabel('en', 'usar')).toBe('use')
    expect(stanceLabel('en', 'evitar')).toBe('avoid')

    expect(severityLabelFor('must')).toBe('Required')
    expect(severityLabelFor('should')).toBe('Recommended')
    expect(severityLabelFor('must', 'es')).toBe('Obligatoria')
    expect(severityLabelFor('should', 'es')).toBe('Recomendada')
    expect(severityLabelFor('must', 'en')).toBe('Required')
    expect(severityLabelFor('should', 'en')).toBe('Recommended')

    expect(whenLabel('es', 'commit')).toBe('commit')
    expect(whenLabel('es', 'tarea')).toBe('tarea')
    expect(whenLabel('es', 'merge')).toBe('merge')
    expect(whenLabel('en', 'commit')).toBe('commit')
    expect(whenLabel('en', 'tarea')).toBe('task')
    expect(whenLabel('en', 'merge')).toBe('merge')
  })

  it('translates serve and format messages used by the CLI', () => {
    expect(t('es', 'cli.serve.missingContext')).toContain('premisa init')
    expect(t('en', 'cli.serve.missingContext')).toContain('premisa init')
    expect(t('en', 'cli.serve.missingContext')).not.toMatch(/No hay|Corre/)
    expect(t('es', 'cli.serve.portInUse', { port: 4319 })).toContain('PREMISA_PORT')
    expect(t('en', 'cli.serve.portInUse', { port: 4319 })).toContain('Port 4319')
    expect(t('en', 'cli.format.newer', { version: 2, supported: 1 })).toContain('Update Premisa')
    expect(t('en', 'cli.format.behind', { version: 0, supported: 1 })).toContain('premisa migrate')
  })

  it('falls back to en unless the value is exactly es', () => {
    expect(resolveLanguage(undefined)).toBe('en')
    expect(resolveLanguage('')).toBe('en')
    expect(resolveLanguage('fr')).toBe('en')
    expect(resolveLanguage('EN')).toBe('en')
    expect(resolveLanguage('en')).toBe('en')
    expect(resolveLanguage('es')).toBe('es')
  })

  it('keeps export labels in Spanish when language is missing', () => {
    expect(exportLanguage(undefined)).toBe('es')
    expect(exportLanguage(null)).toBe('es')
    expect(exportLanguage('')).toBe('es')
    expect(exportLanguage('es')).toBe('es')
    expect(exportLanguage('en')).toBe('en')
    expect(exportLanguage('fr')).toBe('en')
  })
})
