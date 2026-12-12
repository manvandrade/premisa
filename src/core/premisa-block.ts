export const START_MARKER = '<!-- premisa:start -->'
export const END_MARKER = '<!-- premisa:end -->'

export type MergeBlockResult = { ok: true; content: string } | { ok: false; code: 'invalid-markers' }

export function mergePremisaBlock(existing: string | null, block: string): MergeBlockResult {
  if (existing === null || existing.length === 0) return { ok: true, content: withNewline(block, '\n') }

  const newline = existing.includes('\r\n') ? '\r\n' : '\n'
  const rendered = withNewline(block, newline)
  const span = findMarkerSpan(existing)
  if (span === 'invalid') return { ok: false, code: 'invalid-markers' }
  if (span === 'none') {
    const base = existing.endsWith('\n') ? existing : existing + newline
    return { ok: true, content: base + newline + rendered }
  }
  return { ok: true, content: existing.slice(0, span.start) + rendered + existing.slice(span.end) }
}

function withNewline(text: string, newline: '\n' | '\r\n'): string {
  const lf = text.replace(/\r\n/g, '\n')
  return newline === '\n' ? lf : lf.replace(/\n/g, '\r\n')
}

function findMarkerSpan(raw: string): 'none' | 'invalid' | { start: number; end: number } {
  const starts: Array<{ start: number; end: number }> = []
  const ends: Array<{ start: number; end: number }> = []
  let offset = 0
  while (offset <= raw.length) {
    const next = raw.indexOf('\n', offset)
    const lineEnd = next === -1 ? raw.length : next
    const trimmed = raw.slice(offset, lineEnd).replace(/\r$/, '').trim()
    const exclusiveEnd = next === -1 ? raw.length : next + 1
    if (trimmed === START_MARKER) starts.push({ start: offset, end: exclusiveEnd })
    else if (trimmed === END_MARKER) ends.push({ start: offset, end: exclusiveEnd })
    if (next === -1) break
    offset = next + 1
  }

  if (starts.length === 0 && ends.length === 0) return 'none'
  if (starts.length !== 1 || ends.length !== 1) return 'invalid'
  if (ends[0].start < starts[0].start) return 'invalid'
  return { start: starts[0].start, end: ends[0].end }
}

/** The marked block, start marker to end marker inclusive, with LF line ends; null when the markers are missing or invalid. */
export function extractPremisaBlock(content: string): string | null {
  const span = findMarkerSpan(content)
  if (span === 'none' || span === 'invalid') return null
  return withNewline(content.slice(span.start, span.end), '\n')
}
