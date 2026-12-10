import { http } from '../http.js'

/**
 * REST adapter — talks to a JSON REST API (json-server in development, or any
 * backend that follows the same conventions):
 *
 *   GET    /:collection          list
 *   GET    /:collection/:id      read one
 *   POST   /:collection          create
 *   PATCH  /:collection/:id      partial update
 *   DELETE /:collection/:id      delete
 *   GET    /:resource            singular resource (settings, profile …)
 *   PUT    /:resource            replace singular resource
 *
 * Every adapter exposes the same interface (see LocalAdapter), so pages and
 * services never know which one is in use.
 */
export class ApiAdapter {
  /** @param {{ baseUrl: string, timeout?: number }} options */
  constructor({ baseUrl, timeout = 10000 }) {
    this.name = 'api'
    this.label = 'Mock REST API'
    this.baseUrl = baseUrl
    this.timeout = timeout
  }

  #url(...parts) {
    return [this.baseUrl, ...parts.map((p) => encodeURIComponent(String(p)))].join('/')
  }

  list(collection) {
    return http.get(this.#url(collection), { timeout: this.timeout })
  }

  get(collection, id) {
    return http.get(this.#url(collection, id), { timeout: this.timeout })
  }

  create(collection, data) {
    return http.post(this.#url(collection), data, { timeout: this.timeout })
  }

  update(collection, id, patch) {
    return http.patch(this.#url(collection, id), patch, { timeout: this.timeout })
  }

  remove(collection, id) {
    return http.delete(this.#url(collection, id), { timeout: this.timeout })
  }

  getResource(name) {
    return http.get(this.#url(name), { timeout: this.timeout })
  }

  saveResource(name, data) {
    return http.put(this.#url(name), data, { timeout: this.timeout })
  }

  /** Quick reachability check used by the "auto" data-source mode and Settings page. */
  static async probe(baseUrl, timeout = 1500) {
    try {
      await http.get(`${baseUrl}/meta`, { timeout })
      return true
    } catch {
      return false
    }
  }
}
