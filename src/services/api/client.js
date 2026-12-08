import { API_BASE_URL, API_CROSS_SITE, API_TIMEOUT_MS } from '../../config/api'
import { InUseError } from '../categoryService'
import { ValidationError } from '../expenseService'

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export const UNAUTHENTICATED_EVENT = 'kharcha:unauthenticated'
export const PASSWORD_CHANGE_EVENT = 'kharcha:password-change-required'
export const ADMIN_REAUTH_EVENT = 'kharcha:admin-reauth'

/**
 * fetch wrapper: JSON in/out, session cookie, CSRF header on writes, timeouts,
 * and server errors mapped onto the app's existing error types so forms keep
 * showing field errors exactly as before.
 */
export function createApiClient({ baseUrl = API_BASE_URL, crossSite = API_CROSS_SITE, fetchImpl } = {}) {
  let csrfToken = null
  const doFetch = fetchImpl || ((...a) => globalThis.fetch(...a))

  async function request(method, path, body, { timeout = API_TIMEOUT_MS, silent401 = false } = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    const headers = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken
    let res
    try {
      res = await doFetch(baseUrl + path.replace(/^\//, ''), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: crossSite ? 'include' : 'same-origin',
        signal: controller.signal,
        cache: 'no-store',
      })
    } catch (err) {
      throw new ApiError(err?.name === 'AbortError' ? 'The server took too long to respond. Check your connection and try again.' : 'Could not reach the server. Check your internet connection.', {
        code: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      })
    } finally {
      clearTimeout(timer)
    }

    let payload = null
    try {
      payload = await res.json()
    } catch {
      payload = null
    }
    if (res.ok && payload?.ok) {
      if (payload.data && typeof payload.data === 'object' && payload.data.csrfToken) csrfToken = payload.data.csrfToken
      return payload.data
    }

    const err = payload?.error || {}
    const message = err.message || (res.status >= 500 ? 'Something went wrong on the server. Please try again.' : `Request failed (${res.status}).`)
    if (res.status === 401) {
      csrfToken = null
      if (!silent401) globalThis.dispatchEvent?.(new CustomEvent(UNAUTHENTICATED_EVENT, { detail: { message } }))
    }
    if (res.status === 403 && err.code === 'PASSWORD_CHANGE_REQUIRED') globalThis.dispatchEvent?.(new CustomEvent(PASSWORD_CHANGE_EVENT))
    if (res.status === 403 && err.code === 'ADMIN_REAUTH') globalThis.dispatchEvent?.(new CustomEvent(ADMIN_REAUTH_EVENT))
    if (res.status === 422 && err.fields) {
      const fields = Object.fromEntries(Object.entries(err.fields).filter(([, v]) => v))
      const ve = new ValidationError(Object.keys(fields).length ? fields : { form: message })
      ve.message = Object.values(fields)[0] || message
      throw ve
    }
    if (res.status === 409 && err.code === 'IN_USE')
      throw new InUseError(
        message,
        Object.values(err.details || {}).reduce((a, b) => a + b, 0),
      )
    if (res.status === 429) {
      const wait = err.details?.retryAfterSeconds
      throw new ApiError(wait ? `${message} (about ${Math.ceil(wait / 60)} min)` : message, { status: 429, code: err.code, details: err.details })
    }
    throw new ApiError(message, { status: res.status, code: err.code || 'HTTP_' + res.status, details: err.details })
  }

  /** GET a private file (e.g. a feedback photo) with the session cookie; resolves to a Blob. */
  async function blob(path) {
    let res
    try {
      res = await doFetch(baseUrl + path.replace(/^\//, ''), { credentials: crossSite ? 'include' : 'same-origin' })
    } catch {
      throw new ApiError('Could not reach the server. Check your internet connection.')
    }
    if (!res.ok) throw new ApiError(res.status === 404 ? 'Photo not found.' : `Could not load the photo (${res.status}).`, { status: res.status, code: 'HTTP_' + res.status })
    return res.blob()
  }

  return {
    blob,
    get: (p, o) => request('GET', p, undefined, o),
    post: (p, b = {}, o) => request('POST', p, b, o),
    put: (p, b = {}, o) => request('PUT', p, b, o),
    del: (p, o) => request('DELETE', p, undefined, o),
    setCsrf: (t) => (csrfToken = t || null),
    hasCsrf: () => !!csrfToken,
  }
}
