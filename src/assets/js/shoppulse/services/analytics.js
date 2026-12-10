/**
 * Pure business logic: KPIs, time series, breakdowns, customer segmentation
 * and the order workflow. No DOM and no I/O, so everything here is unit-tested
 * (see `tests/analytics.test.mjs`).
 */

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']
export const PAYMENT_METHODS = ['UPI', 'Card', 'Cash on Delivery', 'Net Banking', 'Wallet']
export const CHANNELS = ['Website', 'Mobile App', 'Marketplace']

/** Allowed status transitions (order workflow state machine). */
export const STATUS_FLOW = Object.freeze({
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: []
})

export const nextStatuses = (status) => STATUS_FLOW[status] ?? []

/** Orders that count towards revenue. */
export const isRevenueOrder = (order) => !['cancelled', 'refunded'].includes(order.status)

const DAY = 86400000
export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
export const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x }
const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const monthKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}` }

/**
 * Reference date for "last N days" calculations: the most recent order.
 * Using the data's own timeline (instead of the wall clock) keeps the
 * dashboard meaningful for any snapshot, whenever it is viewed.
 */
export function dataAnchor(orders) {
  if (!orders?.length) return new Date()
  return new Date(Math.max(...orders.map((o) => new Date(o.createdAt).getTime())))
}

/** Range covering `days` calendar days ending on the anchor day (inclusive). */
export function rangeFor(anchor, days) {
  const end = endOfDay(anchor)
  const start = startOfDay(new Date(end.getTime() - (days - 1) * DAY))
  return { start, end, days }
}

/** The equally long range immediately before `range`. */
export function previousRange({ start, days }) {
  const end = new Date(start.getTime() - 1)
  return { start: startOfDay(new Date(end.getTime() - (days - 1) * DAY)), end, days }
}

export const inRange = (iso, { start, end }) => {
  const t = new Date(iso).getTime()
  return t >= start.getTime() && t <= end.getTime()
}

/** Percentage change, or null when there is no baseline. */
export function pctChange(current, previous) {
  if (!previous) return current ? null : 0
  return ((current - previous) / previous) * 100
}

/** Core sales figures for a date range. */
export function summarize(orders, range) {
  const scoped = orders.filter((o) => inRange(o.createdAt, range))
  const valid = scoped.filter(isRevenueOrder)
  const revenue = valid.reduce((s, o) => s + o.total, 0)
  const units = valid.reduce((s, o) => s + o.items.reduce((n, i) => n + i.qty, 0), 0)
  const customers = new Set(valid.map((o) => o.customerId)).size
  const cancelled = scoped.filter((o) => o.status === 'cancelled').length
  return {
    revenue,
    orders: scoped.length,
    validOrders: valid.length,
    aov: valid.length ? revenue / valid.length : 0,
    units,
    customers,
    cancellationRate: scoped.length ? (cancelled / scoped.length) * 100 : 0
  }
}

/** KPI set for the dashboard: current period vs previous period. */
export function kpis(orders, anchor, days) {
  const range = rangeFor(anchor, days)
  const prev = previousRange(range)
  const current = summarize(orders, range)
  const previous = summarize(orders, prev)
  const delta = Object.fromEntries(Object.keys(current).map((k) => [k, pctChange(current[k], previous[k])]))
  return { range, current, previous, delta }
}

/**
 * Revenue & order count bucketed by day or month.
 * @returns {{ keys: string[], dates: Date[], revenue: number[], orders: number[] }}
 */
export function revenueSeries(orders, range, granularity = 'day') {
  const keyOf = granularity === 'month' ? monthKey : dayKey
  const buckets = new Map()
  const cursor = new Date(range.start)
  while (cursor <= range.end) {
    const key = keyOf(cursor)
    if (!buckets.has(key)) buckets.set(key, { date: new Date(cursor), revenue: 0, orders: 0 })
    if (granularity === 'month') { cursor.setDate(1); cursor.setMonth(cursor.getMonth() + 1) } else cursor.setDate(cursor.getDate() + 1)
  }
  for (const o of orders) {
    if (!inRange(o.createdAt, range)) continue
    const bucket = buckets.get(keyOf(o.createdAt))
    if (!bucket) continue
    bucket.orders += 1
    if (isRevenueOrder(o)) bucket.revenue += o.total
  }
  const values = [...buckets.entries()]
  return {
    keys: values.map(([k]) => k),
    dates: values.map(([, v]) => v.date),
    revenue: values.map(([, v]) => Math.round(v.revenue)),
    orders: values.map(([, v]) => v.orders)
  }
}

/** Revenue share per category (line-item level, discounts ignored). */
export function salesByCategory(orders, products, categories, range) {
  const productCat = new Map(products.map((p) => [p.id, p.categoryId]))
  const totals = new Map(categories.map((c) => [c.id, { category: c, revenue: 0, units: 0 }]))
  for (const o of orders) {
    if (!isRevenueOrder(o) || (range && !inRange(o.createdAt, range))) continue
    for (const item of o.items) {
      const entry = totals.get(productCat.get(item.productId))
      if (!entry) continue
      entry.revenue += item.qty * item.unitPrice
      entry.units += item.qty
    }
  }
  return [...totals.values()].sort((a, b) => b.revenue - a.revenue)
}

/** Best sellers by revenue within a range. */
export function topProducts(orders, range, limit = 5) {
  const map = new Map()
  for (const o of orders) {
    if (!isRevenueOrder(o) || (range && !inRange(o.createdAt, range))) continue
    for (const item of o.items) {
      const entry = map.get(item.productId) ?? { productId: item.productId, name: item.name, sku: item.sku, units: 0, revenue: 0 }
      entry.units += item.qty
      entry.revenue += item.qty * item.unitPrice
      map.set(item.productId, entry)
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit)
}

/** Count of orders per status (optionally within a range). */
export function statusCounts(orders, range) {
  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]))
  for (const o of orders) {
    if (range && !inRange(o.createdAt, range)) continue
    counts[o.status] = (counts[o.status] ?? 0) + 1
  }
  return counts
}

/** Generic "group by field and sum revenue" helper (channel, payment method, city). */
export function breakdown(orders, keyFn, range) {
  const map = new Map()
  for (const o of orders) {
    if (!isRevenueOrder(o) || (range && !inRange(o.createdAt, range))) continue
    const key = keyFn(o)
    const entry = map.get(key) ?? { key, orders: 0, revenue: 0 }
    entry.orders += 1
    entry.revenue += o.total
    map.set(key, entry)
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue)
}

/** Lifetime stats per customer, derived from orders. */
export function customerStats(orders) {
  const stats = new Map()
  for (const o of orders) {
    const s = stats.get(o.customerId) ?? { orders: 0, spent: 0, firstOrderAt: o.createdAt, lastOrderAt: o.createdAt }
    s.orders += 1
    if (isRevenueOrder(o)) s.spent += o.total
    if (o.createdAt < s.firstOrderAt) s.firstOrderAt = o.createdAt
    if (o.createdAt > s.lastOrderAt) s.lastOrderAt = o.createdAt
    stats.set(o.customerId, s)
  }
  return stats
}

/** Simple RFM-style segment. */
export function customerSegment(stat) {
  if (!stat || stat.orders === 0) return 'new'
  if (stat.spent >= 50000 || stat.orders >= 12) return 'vip'
  if (stat.orders >= 3) return 'regular'
  return 'new'
}

/** 'in' | 'low' | 'out' */
export function stockStatus(product, threshold = 10) {
  if (product.stock <= 0) return 'out'
  if (product.stock < threshold) return 'low'
  return 'in'
}

/**
 * Build a complete order record from a form submission. Prices are always
 * taken from the product catalogue (never trusted from the form).
 * GST is treated as inclusive (Indian retail convention).
 */
export function buildOrder({ customer, lines, products, paymentMethod, channel, settings = {}, discount = 0, now = new Date() }) {
  const freeShippingThreshold = settings.freeShippingThreshold ?? 999
  const taxRate = settings.taxRate ?? 18
  const items = lines
    .filter((l) => l.productId && l.qty > 0)
    .map((l) => {
      const p = products.find((x) => String(x.id) === String(l.productId))
      if (!p) throw new Error(`Unknown product ${l.productId}`)
      return { productId: p.id, name: p.name, sku: p.sku, qty: Number(l.qty), unitPrice: p.price }
    })
  if (!items.length) throw new Error('An order needs at least one item')

  const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0)
  const safeDiscount = Math.min(Math.max(0, Math.round(discount)), subtotal)
  const taxable = subtotal - safeDiscount
  const shipping = taxable >= freeShippingThreshold ? 0 : 79
  const tax = Math.round((taxable * taxRate) / (100 + taxRate))
  const createdAt = now.toISOString()
  return {
    customerId: customer.id,
    items,
    subtotal,
    discount: safeDiscount,
    shipping,
    tax,
    total: taxable + shipping,
    status: 'pending',
    paymentMethod,
    paymentStatus: paymentMethod === 'Cash on Delivery' ? 'pending' : 'paid',
    channel,
    shippingAddress: { city: customer.city, state: customer.state },
    createdAt,
    updatedAt: createdAt,
    history: [{ status: 'pending', at: createdAt, note: 'Order created from admin panel' }]
  }
}

/** Patch to apply when an order moves to `status`. Throws on an invalid transition. */
export function statusChangePatch(order, status, note, now = new Date()) {
  if (!nextStatuses(order.status).includes(status)) {
    throw new Error(`Cannot move an order from "${order.status}" to "${status}"`)
  }
  const at = now.toISOString()
  let paymentStatus = order.paymentStatus
  if (status === 'refunded') paymentStatus = 'refunded'
  if (status === 'cancelled') paymentStatus = order.paymentStatus === 'paid' ? 'refunded' : 'void'
  if (status === 'delivered' && order.paymentMethod === 'Cash on Delivery') paymentStatus = 'paid'
  return {
    status,
    paymentStatus,
    updatedAt: at,
    history: [...(order.history ?? []), { status, at, note: note || `Status changed to ${status}` }]
  }
}
