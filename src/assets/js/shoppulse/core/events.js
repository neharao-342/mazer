/**
 * Minimal app-wide event bus built on a DOM EventTarget.
 * Used to keep independent widgets in sync (e.g. new order → notification bell).
 */
const bus = new EventTarget()

/**
 * @param {string} type
 * @param {(detail: any) => void} handler
 * @returns {() => void} unsubscribe function
 */
export function on(type, handler) {
  const listener = (event) => handler(event.detail)
  bus.addEventListener(type, listener)
  return () => bus.removeEventListener(type, listener)
}

export function emit(type, detail) {
  bus.dispatchEvent(new CustomEvent(type, { detail }))
}

/**
 * Fires when Mazer's theme toggle switches between light and dark mode.
 * Mazer sets `data-bs-theme` on <html>, so we observe that attribute.
 * @param {(theme: 'light' | 'dark') => void} handler
 */
export function onThemeChange(handler) {
  const observer = new MutationObserver(() => handler(currentTheme()))
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] })
  return () => observer.disconnect()
}

export const currentTheme = () =>
  document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light'
