/**
 * DOM helpers. All dynamic text is escaped before it is inserted as HTML, so
 * data coming from the API/JSON can never inject markup (XSS-safe templating).
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch])

/** Marks a string as trusted HTML so the `html` tag does not escape it. */
class SafeHtml {
  constructor(value) { this.value = value }
  toString() { return this.value }
}
export const raw = (value) => new SafeHtml(String(value ?? ''))

/**
 * Tagged template literal: interpolated values are escaped unless they are
 * produced by `html` / `raw` themselves. Arrays are joined.
 *
 *   html`<td>${customer.name}</td>`          → escaped
 *   html`<ul>${items.map((i) => html`<li>${i}</li>`)}</ul>`  → nested, safe
 */
export function html(strings, ...values) {
  const out = strings.reduce((acc, str, i) => {
    const value = i < values.length ? render(values[i]) : ''
    return acc + str + value
  }, '')
  return new SafeHtml(out)
}

function render(value) {
  if (value instanceof SafeHtml) return value.value
  if (Array.isArray(value)) return value.map(render).join('')
  if (value === false || value === null || value === undefined) return ''
  return escapeHtml(value)
}

export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]

/** Replace the inner HTML of an element with a (safe) template result. */
export function mount(target, content) {
  const el = typeof target === 'string' ? $(target) : target
  if (el) el.innerHTML = Array.isArray(content) ? content.map(String).join('') : String(content ?? '')
  return el
}

/** Debounce a function (used by search inputs). */
export function debounce(fn, wait = 250) {
  let t
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), wait)
  }
}

/** Event delegation: handle `event` on descendants of `root` matching `selector`. */
export function delegate(root, event, selector, handler) {
  root.addEventListener(event, (e) => {
    const target = e.target.closest(selector)
    if (target && root.contains(target)) handler(e, target)
  })
}

/** Bootstrap JS is loaded globally by Mazer's app.js; this avoids bundling a second copy. */
export const bootstrap = () => window.bootstrap
