import { describe, expect, it } from 'vitest'
import { globFileSlug, globSlug, shortGlobHash } from '../src/core/path-slug'

describe('glob slugs', () => {
  it('turns a glob into a stable slug', () => {
    expect(globSlug('src/pagos/**')).toBe('src-pagos')
    expect(globSlug('src/tienda/**')).toBe('src-tienda')
    expect(globSlug('src/devoluciones/**')).toBe('src-devoluciones')
  })

  it('keeps the bare slug when it is unique and adds a short hash on collision', () => {
    expect(globFileSlug('src/pagos/**', ['src/pagos/**', 'src/tienda/**'])).toBe('src-pagos')

    const colliding = ['src/foo_bar/**', 'src/foo-bar/**']
    expect(globSlug(colliding[0]!)).toBe(globSlug(colliding[1]!))
    const first = globFileSlug(colliding[0]!, colliding)
    const second = globFileSlug(colliding[1]!, colliding)
    expect(first).toBe(`src-foo-bar-${shortGlobHash(colliding[0]!)}`)
    expect(second).toBe(`src-foo-bar-${shortGlobHash(colliding[1]!)}`)
    expect(first).not.toBe(second)
    expect(globFileSlug(colliding[0]!, colliding)).toBe(first)
  })
})
