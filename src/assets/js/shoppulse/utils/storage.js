/**
 * Safe wrappers around Web Storage. Storage can throw (private mode, disabled
 * cookies, sandboxed iframes, quota exceeded); the app must keep working with
 * in-memory fallbacks instead of crashing.
 */
const memory = { local: new Map(), session: new Map() }

function wrap(kind) {
  const native = () => (kind === 'local' ? window.localStorage : window.sessionStorage)
  return {
    get(key) {
      try { return native().getItem(key) } catch { return memory[kind].get(key) ?? null }
    },
    set(key, value) {
      try { native().setItem(key, value) } catch { memory[kind].set(key, String(value)) }
    },
    remove(key) {
      try { native().removeItem(key) } catch { /* ignore */ }
      memory[kind].delete(key)
    }
  }
}

export const local = wrap('local')
export const session = wrap('session')
