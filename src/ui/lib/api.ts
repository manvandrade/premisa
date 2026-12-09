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
