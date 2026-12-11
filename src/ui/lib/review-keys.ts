export type ReviewKeyAction =
  | { type: 'select'; id: string }
  | { type: 'confirm' }
  | { type: 'discard' }
  | { type: 'edit' }
  | { type: 'toggle' }

export type ReviewKeyEvent = {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  target?: EventTarget | null
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

/** True when the key belongs to a text field, a select or editable content. */
export function isTypingTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as { tagName?: string; isContentEditable?: boolean }
  return element.isContentEditable === true || TYPING_TAGS.has(element.tagName ?? '')
}

/**
 * Review shortcuts: J/K move, C confirm and go on, X discard, E edit, Space select.
 * Ignored while typing or with a modifier, so browser shortcuts keep working.
 */
export function reviewKeyAction(event: ReviewKeyEvent, ids: readonly string[], currentId: string | null): ReviewKeyAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null
  if (isTypingTarget(event.target)) return null
  const index = currentId === null ? -1 : ids.indexOf(currentId)
  const key = event.key === ' ' ? ' ' : event.key.toLowerCase()

  if (key === 'j') {
    const next = ids[index + 1]
    return next === undefined ? null : { type: 'select', id: next }
  }
  if (key === 'k') {
    const previous = index > 0 ? ids[index - 1] : undefined
    return previous === undefined ? null : { type: 'select', id: previous }
  }
  if (currentId === null || index === -1) return null
  if (key === 'c') return { type: 'confirm' }
  if (key === 'x') return { type: 'discard' }
  if (key === 'e') return { type: 'edit' }
  if (key === ' ') return { type: 'toggle' }
  return null
}

/** Next pending id after the current one, wrapping around; null when none is left. */
export function nextPendingId(ids: readonly string[], pending: ReadonlySet<string>, currentId: string): string | null {
  const start = ids.indexOf(currentId)
  for (let step = 1; step < ids.length; step += 1) {
    const id = ids[(start + step) % ids.length]!
    if (id !== currentId && pending.has(id)) return id
  }
  return null
}
