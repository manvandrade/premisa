import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import type { Item } from './item'
import { itemsDir, PROJECT_DIR, projectDir } from './paths'
import { validateItemFile, type FieldLines, type ItemError } from './validate-item-file'

export type LoadedItem = {
  file: string
  item: Item
  body: string
  lines: FieldLines
}

export type LoadContextResult = {
  items: LoadedItem[]
  errors: ItemError[]
}

export function loadContext(root: string): LoadContextResult {
  const contextDir = projectDir(root)
  if (!isDirectory(contextDir)) {
    return { items: [], errors: [contextError(contextDir, `${PROJECT_DIR} directory not found`)] }
  }

  const itemsDirectory = itemsDir(root)
  if (!isDirectory(itemsDirectory)) {
    return { items: [], errors: [contextError(itemsDirectory, 'items directory not found')] }
  }

  let names: string[]
  try {
    names = readdirSync(itemsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name)
      .sort(compareNames)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Items directory could not be read'
    return { items: [], errors: [contextError(itemsDirectory, message)] }
  }

  const items: LoadedItem[] = []
  const errors: ItemError[] = []
  for (const name of names) {
    const file = path.join(itemsDirectory, name)
    const result = validateItemFile(file)
    if (result.ok) items.push({ file, item: result.item, body: result.body, lines: result.lines })
    else errors.push(...result.errors)
  }

  return { items, errors }
}

function contextError(file: string, message: string): ItemError {
  return { file, line: 1, field: 'context', message }
}

function isDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory()
  } catch {
    return false
  }
}

function compareNames(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}
