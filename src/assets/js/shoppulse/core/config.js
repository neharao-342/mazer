/**
 * Application configuration.
 *
 * Values come from Vite env variables (see `.env.example`) with safe defaults,
 * so the app works with zero configuration.
 *
 *  VITE_DATA_SOURCE   'auto' | 'api' | 'json'   (default: 'auto')
 *  VITE_API_BASE_URL  base URL of the REST API  (default: http://localhost:3001/api)
 */
const env = import.meta.env ?? {}

export const DATA_SOURCES = Object.freeze({
  AUTO: 'auto',
  API: 'api',
  JSON: 'json'
})

export const config = Object.freeze({
  appName: 'ShopPulse',
  dataSource: env.VITE_DATA_SOURCE || DATA_SOURCES.AUTO,
  apiBaseUrl: (env.VITE_API_BASE_URL || 'http://localhost:3001/api').replace(/\/$/, ''),
  /** Static snapshot, served from `/data/db.json` (copied from mock/db.json at build time). */
  jsonUrl: 'data/db.json',
  requestTimeoutMs: 10000,
  probeTimeoutMs: 1500,
  storagePrefix: 'shoppulse:'
})

/** Namespaced localStorage keys used across the app. */
export const STORAGE_KEYS = Object.freeze({
  dataSource: `${config.storagePrefix}data-source`,
  localChanges: `${config.storagePrefix}local-changes:v1`,
  session: `${config.storagePrefix}session`
})
