/**
 * Small presentational helpers that return safe HTML fragments.
 */
import { html } from '../utils/dom.js'
import { colorFor, initials, titleCase } from '../utils/format.js'

const STATUS_LABELS = {
  in: 'In stock', low: 'Low stock', out: 'Out of stock',
  vip: 'VIP', regular: 'Regular', new: 'New',
  void: 'Void', paid: 'Paid', pending: 'Pending', processing: 'Processing', shipped: 'Shipped',
  delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded', active: 'Active', draft: 'Draft'
}

/** Coloured pill for order / payment / stock / segment statuses. */
export const statusBadge = (status) =>
  html`<span class="status-badge status-badge--${status}">${STATUS_LABELS[status] ?? titleCase(status)}</span>`

export const avatar = (name, size = '') =>
  html`<span class="avatar-initials ${size}" style="background:${colorFor(name)}" aria-hidden="true">${initials(name)}</span>`

/** Coloured category tile used instead of product photos. */
export const productThumb = (category, size = '') => {
  const color = category?.color ?? '#5a4bda'
  return html`<span class="product-thumb ${size}" style="color:${color};background:${color}1f" aria-hidden="true"><i class="bi bi-${category?.icon ?? 'box'}"></i></span>`
}

export const delta = (value, { invert = false } = {}) => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return html`<span class="delta flat">new</span>`
  }
  const rounded = Math.abs(value) < 0.05 ? 0 : value
  const good = invert ? rounded < 0 : rounded > 0
  const cls = rounded === 0 ? 'flat' : good ? 'up' : 'down'
  const icon = rounded > 0 ? 'arrow-up-short' : rounded < 0 ? 'arrow-down-short' : 'dash'
  return html`<span class="delta ${cls}"><i class="bi bi-${icon}"></i>${Math.abs(rounded).toFixed(1)}%</span>`
}

export const stars = (rating) => {
  if (!rating) return html`<span class="text-muted small">No ratings</span>`
  return html`<span class="text-warning small text-nowrap" title="${rating} out of 5"><i class="bi bi-star-fill"></i> <span class="text-body">${rating.toFixed(1)}</span></span>`
}
