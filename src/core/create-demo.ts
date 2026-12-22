import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { DEFAULT_LANGUAGE, t, type SupportedLanguage } from './i18n'
import { writeContextGitignore } from './migrations'
import { gitignoreFile, projectDir } from './paths'

export type CreateDemoResult = { ok: true; dir: string } | { ok: false; message: string }

/**
 * Copy the packaged example into `root`.
 * A directory that already contains anything is left untouched.
 */
export function createDemo(root: string, templateDir: string, language: SupportedLanguage = DEFAULT_LANGUAGE): CreateDemoResult {
  const target = path.resolve(root)
  const template = path.resolve(templateDir)

  if (!isDirectory(template)) {
    return { ok: false, message: t(language, 'cli.demo.missingTemplate', { path: template }) }
  }

  const existing = exists(target)
  if (existing && !isDirectory(target)) {
    return { ok: false, message: t(language, 'cli.demo.notDirectory', { path: target }) }
  }
  if (existing && readdirSync(target).length > 0) {
    return { ok: false, message: t(language, 'cli.demo.notEmpty', { path: target }) }
  }

  const names = readdirSync(template)
  const gitignore = gitignoreFile(target)
  try {
    mkdirSync(target, { recursive: true })
    for (const name of names) {
      cpSync(path.join(template, name), path.join(target, name), { recursive: true, force: false })
    }
    // npm pack omits every .gitignore, so the template cannot carry this file.
    writeContextGitignore(projectDir(target))
  } catch (error) {
    rollback(target, names, existing)
    rmSync(gitignore, { force: true })
    const message = error instanceof Error ? error.message : t(language, 'cli.demo.createFailed')
    return { ok: false, message }
  }

  return { ok: true, dir: target }
}

function rollback(target: string, names: string[], existing: boolean): void {
  if (!existing) {
    rmSync(target, { recursive: true, force: true })
    return
  }
  for (const name of names) rmSync(path.join(target, name), { recursive: true, force: true })
}

function exists(filePath: string): boolean {
  try {
    statSync(filePath)
    return true
  } catch {
    return false
  }
}

function isDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory()
  } catch {
    return false
  }
}
