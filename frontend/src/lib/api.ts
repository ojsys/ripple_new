import { session } from './session'

export class ApiError extends Error {
  status: number
  data: unknown
  constructor(status: number, data: unknown) {
    const detail = (data as { detail?: string } | null)?.detail
    super(detail || `Request failed (${status})`)
    this.status = status
    this.data = data
  }
}

function csrfToken() {
  const m = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)
  return m ? decodeURIComponent(m[1]) : session.csrfToken
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init
  const method = (rest.method || (json !== undefined ? 'POST' : 'GET')).toUpperCase()
  const res = await fetch(`/api/v1${path}`, {
    ...rest,
    method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(method !== 'GET' ? { 'X-CSRFToken': csrfToken() } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (res.status === 403 && (data as { code?: string } | null)?.code === 'profile_incomplete') {
    window.location.href = '/accounts/complete-profile/'
  }
  if (!res.ok) throw new ApiError(res.status, data)
  return data as T
}
