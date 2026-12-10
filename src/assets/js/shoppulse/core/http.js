/**
 * Thin wrapper around `fetch` that adds:
 *  - a request timeout (AbortController)
 *  - JSON encoding/decoding
 *  - a typed error (`HttpError`) carrying the status code
 */
export class HttpError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, url?: string, cause?: unknown }} [details]
   */
  constructor(message, { status = 0, url = '', cause } = {}) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.url = url
    this.cause = cause
  }

  /** True when the server could not be reached at all (offline, CORS, timeout). */
  get isNetworkError() {
    return this.status === 0
  }
}

/**
 * Perform an HTTP request and parse the JSON response.
 * @template T
 * @param {string} url
 * @param {RequestInit & { timeout?: number, body?: any }} [options]
 * @returns {Promise<T>}
 */
export async function request(url, { timeout = 10000, body, headers, ...rest } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  const init = {
    ...rest,
    headers: { Accept: 'application/json', ...headers },
    signal: controller.signal
  }
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body)
    init.headers['Content-Type'] = 'application/json'
  }

  let response
  try {
    response = await fetch(url, init)
  } catch (err) {
    const timedOut = err?.name === 'AbortError'
    throw new HttpError(timedOut ? `Request timed out after ${timeout} ms` : 'Network error — the server could not be reached', { url, cause: err })
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    throw new HttpError(`Request failed with status ${response.status}`, { status: response.status, url })
  }
  if (response.status === 204) return null

  const text = await response.text()
  try {
    return text ? JSON.parse(text) : null
  } catch (err) {
    throw new HttpError('Response is not valid JSON', { status: response.status, url, cause: err })
  }
}

export const http = {
  get: (url, opts) => request(url, { ...opts, method: 'GET' }),
  post: (url, body, opts) => request(url, { ...opts, method: 'POST', body }),
  put: (url, body, opts) => request(url, { ...opts, method: 'PUT', body }),
  patch: (url, body, opts) => request(url, { ...opts, method: 'PATCH', body }),
  delete: (url, opts) => request(url, { ...opts, method: 'DELETE' })
}
