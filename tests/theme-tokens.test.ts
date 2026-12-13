import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ui = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name)
    if (statSync(file).isDirectory()) return sourceFiles(file)
    return /\.(tsx?|css)$/.test(name) ? [file] : []
  })
}

/** Colours live in the theme (styles.css :root), so another theme only has to redefine the variables. */
const THEME = path.join(ui, 'styles.css')
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(/g

describe('theme tokens', () => {
  it('no UI file outside the theme hardcodes a colour', () => {
    const offenders = sourceFiles(ui)
      .filter((file) => file !== THEME)
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .flatMap((line, index) => (line.match(RAW_COLOR) ? [`${path.relative(ui, file)}:${index + 1}: ${line.trim()}`] : [])),
      )
    expect(offenders).toEqual([])
  })

  it('the theme defines every colour token the UI reads with var()', () => {
    const theme = readFileSync(THEME, 'utf8')
    const defined = new Set([...theme.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]))
    const used = new Set(
      sourceFiles(ui)
        .filter((file) => file !== THEME)
        .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/(?:var\(|themeColor\(')(--[\w-]+)/g)].map((match) => match[1]!)),
    )
    const missing = [...used].filter((token) => !defined.has(token) && !/^--(color|tw|radix)-|^--(gap|spacing)$/.test(token))
    expect(missing).toEqual([])
  })
})
