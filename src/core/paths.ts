/** Folder that holds a project's Premisa files. */
export const PROJECT_DIR = '.premisa'

function join(...segments: string[]): string {
  return segments.filter((segment) => segment.length > 0).join('/').replace(/\/+/g, '/')
}

function relative(...segments: string[]): string {
  return join(PROJECT_DIR, ...segments)
}

export function projectDir(root: string): string {
  return join(root, PROJECT_DIR)
}

export function itemsDir(root: string): string {
  return join(projectDir(root), 'items')
}

export function itemsPath(): string {
  return relative('items')
}

export function itemFile(root: string, id: string): string {
  return join(itemsDir(root), `${id}.md`)
}

export function itemPath(id: string): string {
  return relative('items', `${id}.md`)
}

export function sourcesDir(root: string): string {
  return join(projectDir(root), 'sources')
}

export function sourcesPath(): string {
  return relative('sources')
}

export function configFile(root: string): string {
  return join(projectDir(root), 'config.yml')
}

export function configPath(): string {
  return relative('config.yml')
}

export function lockFile(root: string): string {
  return join(projectDir(root), 'premisa.lock')
}

export function lockPath(): string {
  return relative('premisa.lock')
}

export function briefFile(root: string): string {
  return join(projectDir(root), 'brief.md')
}

export function briefPath(): string {
  return relative('brief.md')
}

export function backupsDir(root: string): string {
  return join(projectDir(root), '.backups')
}

export function backupsPath(): string {
  return relative('.backups')
}

export function gitignoreFile(root: string): string {
  return join(projectDir(root), '.gitignore')
}

export function gitignorePath(): string {
  return relative('.gitignore')
}
