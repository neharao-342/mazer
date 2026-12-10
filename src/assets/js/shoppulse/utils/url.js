/**
 * Keep UI state (filters, search, page) in the URL query string, so filtered
 * views can be bookmarked, shared and survive a page refresh.
 */
export function readQuery(defaults = {}) {
  const params = new URLSearchParams(window.location.search)
  const state = { ...defaults }
  for (const key of Object.keys(defaults)) {
    if (!params.has(key)) continue
    const value = params.get(key)
    state[key] = typeof defaults[key] === 'number' ? Number(value) || defaults[key] : value
  }
  return state
}

export function writeQuery(state, defaults = {}) {
  const params = new URLSearchParams(window.location.search)
  for (const [key, value] of Object.entries(state)) {
    if (value === '' || value === null || value === undefined || value === defaults[key]) params.delete(key)
    else params.set(key, value)
  }
  const query = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
}

export const getParam = (name) => new URLSearchParams(window.location.search).get(name)
