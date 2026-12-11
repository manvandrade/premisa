import { execFileSync } from 'node:child_process'

export type Reviewer = {
  name: string | null
  email: string | null
}

export function readReviewer(root: string, env: NodeJS.ProcessEnv = process.env): Reviewer {
  return {
    name: gitConfig(root, 'user.name', env),
    email: gitConfig(root, 'user.email', env),
  }
}

function gitConfig(root: string, key: string, env: NodeJS.ProcessEnv): string | null {
  try {
    const value = execFileSync('git', ['-C', root, 'config', '--get', key], {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore'],
      env,
    }).trim()
    return value.length > 0 ? value : null
  } catch {
    return null
  }
}
