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
  const response = await fetch(input, init)
  const body: unknown = await response.json().catch(() => null)
  const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : undefined
  const message = typeof record?.message === 'string' ? record.message : response.statusText
  const code = typeof record?.code === 'string' ? record.code : undefined
  if (!response.ok) throw new ApiError(response.status, message, code, body)
  return body as T
}

export type ItemStatusValue = 'propuesto' | 'confirmado'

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
