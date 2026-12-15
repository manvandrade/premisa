import { randomBytes, timingSafeEqual } from 'node:crypto'

/** Session token: 32 random bytes, base64url. Never written to a file or a log line of its own. */
export function createSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

/** Constant-time comparison. A missing or different-length token does not match. */
export function tokensMatch(expected: string, provided: string | undefined): boolean {
  if (expected.length === 0 || provided === undefined || provided.length === 0) return false
  const wanted = Buffer.from(expected)
  const actual = Buffer.from(provided)
  if (wanted.length !== actual.length) return false
  return timingSafeEqual(wanted, actual)
}
