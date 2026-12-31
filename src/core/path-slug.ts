import { sha256Hex } from './sha256'

/** Stable slug for a glob: lowercase, non-alphanumerics become `-`. `src/pagos/**` → `src-pagos`. */
export function globSlug(glob: string): string {
  const slug = glob
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug.length > 0 ? slug : 'path'
}

/** Short hash of the glob, used only when two globs share a slug. Never a counter. */
export function shortGlobHash(glob: string): string {
  return sha256Hex(glob).slice(0, 8)
}

/**
 * File slug for `glob` among `allGlobs`. Unique slugs stay bare; colliding ones
 * all take the hash suffix so a later glob cannot steal an existing name with a counter.
 */
export function globFileSlug(glob: string, allGlobs: readonly string[]): string {
  const slug = globSlug(glob)
  const collisions = allGlobs.filter((entry) => globSlug(entry) === slug)
  return collisions.length > 1 ? `${slug}-${shortGlobHash(glob)}` : slug
}
