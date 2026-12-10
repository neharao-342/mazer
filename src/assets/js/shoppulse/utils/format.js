/**
 * Locale-aware formatting helpers (built on Intl).
 * Locale and currency default to the Indian market and can be changed at
 * runtime from the store settings via `setLocale()`.
 */
let LOCALE = 'en-IN'
let CURRENCY = 'INR'
let formatters = {}

export function setLocale({ locale, currency } = {}) {
  if (locale) LOCALE = locale
  if (currency) CURRENCY = currency
  formatters = {}
}

const cached = (key, factory) => (formatters[key] ??= factory())

/** ₹1,23,456 */
export const currency = (value, { decimals = 0 } = {}) =>
  cached(`cur${decimals}`, () => new Intl.NumberFormat(LOCALE, {
    style: 'currency', currency: CURRENCY, minimumFractionDigits: decimals, maximumFractionDigits: decimals
  })).format(Number(value) || 0)

/** ₹4.4L / ₹1.2Cr (en-IN) or ₹4.4M (others) — for chart axes & KPI cards */
export const compactCurrency = (value) =>
  cached('curCompact', () => new Intl.NumberFormat(LOCALE, {
    style: 'currency', currency: CURRENCY, notation: 'compact', maximumFractionDigits: 1
  })).format(Number(value) || 0)

export const number = (value) => cached('num', () => new Intl.NumberFormat(LOCALE)).format(Number(value) || 0)

export const percent = (value, decimals = 1) =>
  `${(Number(value) || 0).toFixed(decimals).replace(/\.0+$/, '')}%`

const DATE_STYLES = {
  date: { day: '2-digit', month: 'short', year: 'numeric' },
  short: { day: '2-digit', month: 'short' },
  datetime: { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  time: { hour: '2-digit', minute: '2-digit' },
  month: { month: 'short', year: '2-digit' }
}

/** @param {string|number|Date} value @param {keyof DATE_STYLES} style */
export const date = (value, style = 'date') => {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return cached(`date-${style}`, () => new Intl.DateTimeFormat(LOCALE, DATE_STYLES[style])).format(d)
}

/** "3 hours ago", "2 days ago" — relative to `now` (defaults to the current time). */
export const relativeTime = (value, now = new Date()) => {
  const diffSeconds = (new Date(value).getTime() - now.getTime()) / 1000
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
  const rtf = cached('rtf', () => new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }))
  for (const [unit, secs] of units) {
    if (Math.abs(diffSeconds) >= secs) return rtf.format(Math.round(diffSeconds / secs), unit)
  }
  return 'just now'
}

export const titleCase = (str = '') => str.replace(/\b\w/g, (c) => c.toUpperCase())

/** "Ananya Rao" → "AR" */
export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')

/** Stable colour for a string (used for initials avatars). */
const AVATAR_COLORS = ['#5a4bda', '#ff7a59', '#14b8a6', '#0ea5e9', '#ec4899', '#f59e0b', '#8b5cf6', '#16a34a']
export const colorFor = (seed = '') => {
  let hash = 0
  for (const ch of String(seed)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}
