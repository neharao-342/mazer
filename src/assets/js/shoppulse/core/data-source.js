import { config, DATA_SOURCES, STORAGE_KEYS } from './config.js'
import { ApiAdapter } from './adapters/api-adapter.js'
import { LocalAdapter } from './adapters/local-adapter.js'
import { emit } from './events.js'
import { local, session } from '../utils/storage.js'

const SESSION_PROBE_KEY = `${config.storagePrefix}api-reachable`
const isLocalHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

/**
 * Which data source the user asked for, in priority order:
 *   1. `?source=api|json|auto` in the URL (handy for demos / reviewers)
 *   2. choice saved on the Settings page (localStorage)
 *   3. `VITE_DATA_SOURCE` build-time env variable
 *   4. 'auto'
 */
export function getPreferredSource() {
  const fromUrl = new URLSearchParams(window.location.search).get('source')
  if (fromUrl && Object.values(DATA_SOURCES).includes(fromUrl)) {
    local.set(STORAGE_KEYS.dataSource, fromUrl)
    return fromUrl
  }
  const stored = local.get(STORAGE_KEYS.dataSource)
  if (stored && Object.values(DATA_SOURCES).includes(stored)) return stored
  return config.dataSource
}

export function setPreferredSource(source) {
  local.set(STORAGE_KEYS.dataSource, source)
  session.remove(SESSION_PROBE_KEY)
}

export const localAdapter = new LocalAdapter({ url: config.jsonUrl, storageKey: STORAGE_KEYS.localChanges })
export const apiAdapter = new ApiAdapter({ baseUrl: config.apiBaseUrl, timeout: config.requestTimeoutMs })

/**
 * In 'auto' mode we use the REST API when it is reachable and fall back to the
 * static JSON snapshot otherwise. The probe only runs when the app itself is
 * served from localhost: a deployed demo never tries to reach the visitor's
 * machine (which would also trigger browser "local network access" prompts).
 * The probe result is cached for the browser session.
 */
async function resolveAuto() {
  const forcedApi = config.apiBaseUrl && !/localhost|127\.0\.0\.1/.test(config.apiBaseUrl)
  if (!isLocalHost() && !forcedApi) return localAdapter

  const cached = session.get(SESSION_PROBE_KEY)
  if (cached !== null) return cached === '1' ? apiAdapter : localAdapter

  const reachable = await ApiAdapter.probe(config.apiBaseUrl, config.probeTimeoutMs)
  session.set(SESSION_PROBE_KEY, reachable ? '1' : '0')
  return reachable ? apiAdapter : localAdapter
}

let adapterPromise = null

/**
 * Resolve the active adapter (memoised per page load).
 * @returns {Promise<ApiAdapter | LocalAdapter>}
 */
export function getAdapter() {
  if (!adapterPromise) {
    adapterPromise = (async () => {
      const preferred = getPreferredSource()
      const adapter =
        preferred === DATA_SOURCES.API ? apiAdapter
          : preferred === DATA_SOURCES.JSON ? localAdapter
            : await resolveAuto()
      emit('datasource:resolved', { name: adapter.name, label: adapter.label, preferred })
      return adapter
    })()
  }
  return adapterPromise
}

/**
 * Facade used by the service layer. Every call is routed to the active adapter
 * and every write broadcasts a `data:changed` event so other widgets on the page
 * (e.g. the notification bell) can refresh.
 */
export const db = {
  async list(collection) { return (await getAdapter()).list(collection) },
  async get(collection, id) { return (await getAdapter()).get(collection, id) },
  async getResource(name) { return (await getAdapter()).getResource(name) },

  async create(collection, data) {
    const result = await (await getAdapter()).create(collection, data)
    emit('data:changed', { collection, action: 'create', record: result })
    return result
  },
  async update(collection, id, patch) {
    const result = await (await getAdapter()).update(collection, id, patch)
    emit('data:changed', { collection, action: 'update', record: result })
    return result
  },
  async remove(collection, id) {
    await (await getAdapter()).remove(collection, id)
    emit('data:changed', { collection, action: 'delete', id })
  },
  async saveResource(name, data) {
    const result = await (await getAdapter()).saveResource(name, data)
    emit('data:changed', { collection: name, action: 'update', record: result })
    return result
  }
}
