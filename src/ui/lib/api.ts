const SESSION_TOKEN_KEY = 'premisa-token'
const SESSION_TOKEN_HEADER = 'X-Premisa-Token'

type TokenStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

type TokenLocation = { pathname: string; search: string; hash: string }
type TokenHistory = { readonly state: unknown; replaceState(state: unknown, unused: string, url?: string | URL | null): void }

/** Reads ?token=, keeps it for this tab and removes it from the address bar. */
export function captureSessionToken(location?: TokenLocation, history?: TokenHistory, storage?: TokenStorage): void {
  const loc = location ?? browserLocation()
  const hist = history ?? browserHistory()
  const store = storage ?? browserStorage()
  if (!loc || !hist || !store) return
  const params = new URLSearchParams(loc.search)
  const token = params.get('token')
  if (!token) return
  store.setItem(SESSION_TOKEN_KEY, token)
  params.delete('token')
  const search = params.toString()
  hist.replaceState(hist.state, '', `${loc.pathname}${search.length > 0 ? `?${search}` : ''}${loc.hash}`)
}

function sessionToken(): string | undefined {
  const token = browserStorage()?.getItem(SESSION_TOKEN_KEY)
  return token && token.length > 0 ? token : undefined
}

function browserStorage(): TokenStorage | undefined {
  const storage = (globalThis as { sessionStorage?: TokenStorage }).sessionStorage
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return undefined
  return storage
}

function browserLocation(): TokenLocation | undefined {
  const location = (globalThis as { location?: TokenLocation }).location
  if (!location || typeof location.pathname !== 'string' || typeof location.search !== 'string') return undefined
  return location
}

function browserHistory(): TokenHistory | undefined {
  const history = (globalThis as { history?: TokenHistory }).history
  if (!history || typeof history.replaceState !== 'function') return undefined
  return history
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly body: unknown

  constructor(status: number, message: string, code: string | undefined, body: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.body = body
  }
}

export async function apiFetch<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  const token = sessionToken()
  if (token && !headers.has(SESSION_TOKEN_HEADER)) headers.set(SESSION_TOKEN_HEADER, token)
  const response = await fetch(input, { ...init, headers })
  const body: unknown = await response.json().catch(() => null)
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : undefined
  const message = typeof record?.message === 'string' ? record.message : response.statusText
  const code = typeof record?.code === 'string' ? record.code : undefined
  if (!response.ok) throw new ApiError(response.status, message, code, body)
  return body as T
}

export type ItemStatusValue = 'propuesto' | 'confirmado'

export async function confirmItem(id: string, supersedes: readonly string[] = []): Promise<void> {
  await apiFetch(`/api/items/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(supersedes.length > 0 ? { supersedes } : {}),
  })
}

export async function setStatus(ids: readonly string[], status: ItemStatusValue, reviewNote?: string): Promise<void> {
  const note = reviewNote?.trim() ? { review_note: reviewNote.trim() } : {}
  const single = ids.length === 1
  await apiFetch(single ? `/api/items/${encodeURIComponent(ids[0]!)}/status` : '/api/items/status', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(single ? { status, ...note } : { ids, status, ...note }),
  })
}

export async function discardItem(id: string): Promise<void> {
  await apiFetch(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function restoreItem(id: string): Promise<void> {
  await apiFetch(`/api/items/${encodeURIComponent(id)}/restore`, { method: 'POST' })
}
