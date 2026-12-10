/**
 * Unit tests for the pure business logic (no browser needed).
 * Run with:  npm test   (uses Node's built-in test runner)
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOrder, customerSegment, customerStats, dataAnchor, kpis, nextStatuses, pctChange,
  previousRange, rangeFor, revenueSeries, salesByCategory, statusChangePatch, statusCounts,
  stockStatus, summarize, topProducts
} from '../src/assets/js/shoppulse/services/analytics.js'

const order = (id, createdAt, total, status = 'delivered', extra = {}) => ({
  id, createdAt, total, status, customerId: extra.customerId ?? 1,
  items: extra.items ?? [{ productId: 1, name: 'A', sku: 'AAA-0001', qty: 1, unitPrice: total }],
  paymentMethod: 'UPI', paymentStatus: 'paid', history: [{ status: 'pending', at: createdAt }], ...extra
})

const orders = [
  order(1, '2026-12-10T10:00:00', 1000),
  order(2, '2026-12-09T10:00:00', 2000),
  order(3, '2026-12-08T10:00:00', 500, 'cancelled'),
  order(4, '2026-12-03T10:00:00', 1500, 'delivered', { customerId: 2 }),
  order(5, '2026-12-02T10:00:00', 800, 'refunded', { customerId: 2 })
]

describe('date ranges', () => {
  test('dataAnchor uses the latest order', () => {
    assert.equal(dataAnchor(orders).toISOString(), new Date('2026-12-10T10:00:00').toISOString())
  })
  test('rangeFor covers N whole days ending on the anchor', () => {
    const r = rangeFor(new Date('2026-12-10T10:00:00'), 7)
    assert.equal(r.start.getDate(), 4)
    assert.equal(r.end.getDate(), 10)
    assert.equal(r.end.getHours(), 23)
  })
  test('previousRange is the same length and immediately before', () => {
    const r = rangeFor(new Date('2026-12-10T10:00:00'), 7)
    const p = previousRange(r)
    assert.equal(p.end.getTime(), r.start.getTime() - 1)
    assert.equal(p.start.getDate(), 27) // 27 Nov
  })
})

describe('summaries & KPIs', () => {
  test('cancelled and refunded orders are excluded from revenue', () => {
    const s = summarize(orders, rangeFor(new Date('2026-12-10T10:00:00'), 30))
    assert.equal(s.revenue, 4500)
    assert.equal(s.orders, 5)
    assert.equal(s.validOrders, 3)
    assert.equal(s.aov, 1500)
    assert.equal(s.cancellationRate, 20)
  })
  test('kpis compare with the previous period', () => {
    const k = kpis(orders, new Date('2026-12-10T10:00:00'), 7)
    assert.equal(k.current.revenue, 3000) // orders 1, 2 (3 is cancelled)
    assert.equal(k.previous.revenue, 1500) // order 4 (5 is refunded)
    assert.equal(k.delta.revenue, 100)
  })
  test('pctChange handles a zero baseline', () => {
    assert.equal(pctChange(10, 0), null)
    assert.equal(pctChange(0, 0), 0)
    assert.equal(pctChange(50, 100), -50)
  })
})

describe('series & breakdowns', () => {
  test('daily revenue series has one bucket per day, zero-filled', () => {
    const s = revenueSeries(orders, rangeFor(new Date('2026-12-10T10:00:00'), 3), 'day')
    assert.deepEqual(s.revenue, [0, 2000, 1000])
    assert.deepEqual(s.orders, [1, 1, 1])
  })
  test('monthly series groups by calendar month', () => {
    const range = { start: new Date('2026-11-01T00:00:00'), end: new Date('2026-12-31T23:59:59') }
    const s = revenueSeries(orders, range, 'month')
    assert.equal(s.keys.length, 2)
    assert.equal(s.revenue[1], 4500)
  })
  test('status counts include every status', () => {
    const c = statusCounts(orders)
    assert.equal(c.delivered, 3)
    assert.equal(c.cancelled, 1)
    assert.equal(c.pending, 0)
  })
  test('sales by category and top products use line items', () => {
    const products = [{ id: 1, categoryId: 9 }]
    const cats = [{ id: 9, name: 'Cat' }]
    assert.equal(salesByCategory(orders, products, cats)[0].revenue, 4500)
    assert.equal(topProducts(orders, null, 1)[0].units, 3)
  })
})

describe('customers & inventory', () => {
  test('customer stats aggregate orders and spend', () => {
    const stats = customerStats(orders)
    assert.equal(stats.get(1).orders, 3)
    assert.equal(stats.get(1).spent, 3000)
    assert.equal(stats.get(2).lastOrderAt, '2026-12-03T10:00:00')
  })
  test('segments', () => {
    assert.equal(customerSegment(undefined), 'new')
    assert.equal(customerSegment({ orders: 2, spent: 1000 }), 'new')
    assert.equal(customerSegment({ orders: 3, spent: 1000 }), 'regular')
    assert.equal(customerSegment({ orders: 1, spent: 60000 }), 'vip')
  })
  test('stock status thresholds', () => {
    assert.equal(stockStatus({ stock: 0 }), 'out')
    assert.equal(stockStatus({ stock: 9 }), 'low')
    assert.equal(stockStatus({ stock: 10 }), 'in')
    assert.equal(stockStatus({ stock: 15 }, 20), 'low')
  })
})

describe('order creation', () => {
  const products = [
    { id: 1, name: 'Kettle', sku: 'HOM-0001', price: 1299 },
    { id: 2, name: 'Pen', sku: 'BOO-0002', price: 300 }
  ]
  const customer = { id: 7, city: 'Pune', state: 'Maharashtra' }

  test('prices come from the catalogue and GST is inclusive', () => {
    const o = buildOrder({ customer, products, lines: [{ productId: '1', qty: 2 }], paymentMethod: 'UPI', channel: 'Website' })
    assert.equal(o.subtotal, 2598)
    assert.equal(o.shipping, 0) // above free-shipping threshold
    assert.equal(o.total, 2598)
    assert.equal(o.tax, Math.round((2598 * 18) / 118))
    assert.equal(o.status, 'pending')
    assert.equal(o.paymentStatus, 'paid')
  })
  test('shipping is charged below the threshold; discount is capped', () => {
    const o = buildOrder({ customer, products, lines: [{ productId: 2, qty: 1 }], discount: 5000, paymentMethod: 'Cash on Delivery', channel: 'Website' })
    assert.equal(o.discount, 300)
    assert.equal(o.shipping, 79)
    assert.equal(o.total, 79)
    assert.equal(o.paymentStatus, 'pending')
  })
  test('rejects an order without items', () => {
    assert.throws(() => buildOrder({ customer, products, lines: [{ productId: '', qty: 1 }] }), /at least one item/)
  })
})

describe('order workflow', () => {
  test('allowed transitions', () => {
    assert.deepEqual(nextStatuses('pending'), ['processing', 'cancelled'])
    assert.deepEqual(nextStatuses('delivered'), ['refunded'])
    assert.deepEqual(nextStatuses('cancelled'), [])
  })
  test('status change appends history and updates payment', () => {
    const o = order(9, '2026-12-01T10:00:00', 999, 'shipped', { paymentMethod: 'Cash on Delivery', paymentStatus: 'pending' })
    const patch = statusChangePatch(o, 'delivered', 'Left with security', new Date('2026-12-03T10:00:00Z'))
    assert.equal(patch.status, 'delivered')
    assert.equal(patch.paymentStatus, 'paid')
    assert.equal(patch.history.at(-1).note, 'Left with security')
  })
  test('invalid transitions throw', () => {
    assert.throws(() => statusChangePatch(order(9, '2026-12-01', 1, 'delivered'), 'pending'), /Cannot move/)
  })
})
