import { http, HttpError } from '../http.js'
import { local } from '../../utils/storage.js'

const clone = (value) => (value === null || value === undefined ? value : JSON.parse(JSON.stringify(value)))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Static JSON adapter.
 *
 * Reads the bundled `data/db.json` snapshot and keeps user changes in a small
 * change journal in localStorage (only the records that changed are stored, not
 * the whole database). This lets the live demo support create / update / delete
 * with no backend, while the original JSON file stays untouched.
 *
 * Journal shape:
 *   { collections: { orders: { upserts: { [id]: record }, deletes: [id] } },
 *     resources:   { settings: {...} } }
 */
export class LocalAdapter {
  /** @param {{ url: string, storageKey: string, latency?: number }} options */
  constructor({ url, storageKey, latency = 120 }) {
    this.name = 'json'
    this.label = 'Static JSON'
    this.url = url
    this.storageKey = storageKey
    this.latency = latency
    /** @type {Promise<Record<string, any>> | null} */
    this.dbPromise = null
  }

  // ---------- internal helpers ----------

  #loadJournal() {
    try {
      const raw = local.get(this.storageKey)
      const parsed = raw ? JSON.parse(raw) : null
      return { collections: parsed?.collections ?? {}, resources: parsed?.resources ?? {} }
    } catch {
      return { collections: {}, resources: {} }
    }
  }

  #saveJournal(journal) {
    try {
      local.set(this.storageKey, JSON.stringify(journal))
    } catch (err) {
      console.warn('[ShopPulse] Could not persist local changes', err)
    }
  }

  /** Load the snapshot once and apply the change journal on top of it. */
  async #db() {
    if (!this.dbPromise) {
      this.dbPromise = http.get(this.url).then((snapshot) => {
        const journal = this.#loadJournal()
        for (const [name, { upserts = {}, deletes = [] }] of Object.entries(journal.collections)) {
          const rows = Array.isArray(snapshot[name]) ? snapshot[name] : []
          const byId = new Map(rows.map((r) => [String(r.id), r]))
          deletes.forEach((id) => byId.delete(String(id)))
          Object.entries(upserts).forEach(([id, record]) => byId.set(String(id), record))
          snapshot[name] = [...byId.values()]
        }
        Object.assign(snapshot, journal.resources)
        return snapshot
      })
      // Allow a retry if the first load failed
      this.dbPromise.catch(() => { this.dbPromise = null })
    }
    await sleep(this.latency)
    return this.dbPromise
  }

  #collection(db, name) {
    if (!Array.isArray(db[name])) throw new HttpError(`Unknown collection "${name}"`, { status: 404 })
    return db[name]
  }

  #journal(mutator) {
    const journal = this.#loadJournal()
    mutator(journal)
    this.#saveJournal(journal)
  }

  #recordUpsert(collection, record) {
    this.#journal((j) => {
      const entry = (j.collections[collection] ??= { upserts: {}, deletes: [] })
      entry.upserts[record.id] = record
      entry.deletes = entry.deletes.filter((id) => String(id) !== String(record.id))
    })
  }

  // ---------- public interface (same as ApiAdapter) ----------

  async list(collection) {
    const db = await this.#db()
    return clone(this.#collection(db, collection))
  }

  async get(collection, id) {
    const db = await this.#db()
    const record = this.#collection(db, collection).find((r) => String(r.id) === String(id))
    if (!record) throw new HttpError(`${collection} #${id} not found`, { status: 404 })
    return clone(record)
  }

  async create(collection, data) {
    const db = await this.#db()
    const rows = this.#collection(db, collection)
    const nextId = rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1
    const record = { ...clone(data), id: data.id ?? nextId }
    rows.push(record)
    this.#recordUpsert(collection, record)
    return clone(record)
  }

  async update(collection, id, patch) {
    const db = await this.#db()
    const rows = this.#collection(db, collection)
    const index = rows.findIndex((r) => String(r.id) === String(id))
    if (index === -1) throw new HttpError(`${collection} #${id} not found`, { status: 404 })
    rows[index] = { ...rows[index], ...clone(patch), id: rows[index].id }
    this.#recordUpsert(collection, rows[index])
    return clone(rows[index])
  }

  async remove(collection, id) {
    const db = await this.#db()
    const rows = this.#collection(db, collection)
    const index = rows.findIndex((r) => String(r.id) === String(id))
    if (index === -1) throw new HttpError(`${collection} #${id} not found`, { status: 404 })
    rows.splice(index, 1)
    this.#journal((j) => {
      const entry = (j.collections[collection] ??= { upserts: {}, deletes: [] })
      delete entry.upserts[id]
      if (!entry.deletes.some((d) => String(d) === String(id))) entry.deletes.push(id)
    })
    return null
  }

  async getResource(name) {
    const db = await this.#db()
    if (!(name in db)) throw new HttpError(`Unknown resource "${name}"`, { status: 404 })
    return clone(db[name])
  }

  async saveResource(name, data) {
    const db = await this.#db()
    db[name] = clone(data)
    this.#journal((j) => { j.resources[name] = clone(data) })
    return clone(data)
  }

  // ---------- local-only helpers ----------

  /** Number of locally changed records (shown on the Settings page). */
  pendingChangeCount() {
    const { collections, resources } = this.#loadJournal()
    const records = Object.values(collections).reduce(
      (sum, c) => sum + Object.keys(c.upserts ?? {}).length + (c.deletes ?? []).length, 0)
    return records + Object.keys(resources).length
  }

  /** Discard local changes and go back to the original snapshot. */
  reset() {
    local.remove(this.storageKey)
    this.dbPromise = null
  }
}
