/**
 * Service layer — domain operations used by the pages.
 *
 * Pages never call fetch() directly: they call these services, which call the
 * `db` facade, which routes to the active adapter (REST API or static JSON).
 *
 *   page ──► service ──► db facade ──► ApiAdapter | LocalAdapter
 */
import { db } from '../core/data-source.js'
import { buildOrder, statusChangePatch } from './analytics.js'

const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt)

/** Load several collections/resources in parallel: `await loadStore(['orders', 'products'])`. */
export async function loadStore(names) {
  const resources = new Set(['settings', 'profile', 'targets', 'meta'])
  const values = await Promise.all(names.map((n) => (resources.has(n) ? db.getResource(n) : db.list(n))))
  return Object.fromEntries(names.map((n, i) => [n, values[i]]))
}

// ---------------------------------------------------------------- Orders
export const ordersService = {
  async list() {
    return (await db.list('orders')).sort(byNewest)
  },

  get: (id) => db.get('orders', id),

  /**
   * Create an order from the "New order" form: totals are computed from the
   * catalogue, stock is reserved and a notification is raised.
   */
  async create({ customer, lines, paymentMethod, channel, discount, products, settings, orders }) {
    const draft = buildOrder({ customer, lines, products, paymentMethod, channel, discount, settings })
    const nextNo = Math.max(10000, ...orders.map((o) => Number(o.id) || 0)) + 1
    const order = await db.create('orders', { id: nextNo, number: `SP-${nextNo}`, ...draft })

    await Promise.all(order.items.map((item) => {
      const product = products.find((p) => p.id === item.productId)
      return db.update('products', product.id, {
        stock: Math.max(0, product.stock - item.qty),
        sold: (product.sold ?? 0) + item.qty
      })
    }))

    await notificationsService.push({
      type: 'order', icon: 'cart-check', color: 'primary',
      title: `New order ${order.number}`,
      message: `${customer.name} · ${order.items.length} item(s)`,
      link: `order-detail.html?id=${order.id}`
    })
    return order
  },

  /** Move an order through the workflow (validated by the state machine). */
  async updateStatus(order, status, note) {
    const patch = statusChangePatch(order, status, note)
    const updated = await db.update('orders', order.id, patch)

    // Return items to stock when an order is cancelled or refunded
    if (status === 'cancelled' || status === 'refunded') {
      const products = await db.list('products')
      await Promise.all(order.items.map((item) => {
        const product = products.find((p) => p.id === item.productId)
        if (!product) return null
        return db.update('products', product.id, {
          stock: product.stock + item.qty,
          sold: Math.max(0, (product.sold ?? 0) - item.qty)
        })
      }))
    }
    return updated
  },

  remove: (id) => db.remove('orders', id)
}

// ---------------------------------------------------------------- Products
export const productsService = {
  list: () => db.list('products'),
  create: (data) => db.create('products', { ...data, sold: 0, rating: 0, createdAt: new Date().toISOString() }),
  update: (id, data) => db.update('products', id, data),
  remove: (id) => db.remove('products', id)
}

export const categoriesService = {
  list: () => db.list('categories')
}

// ---------------------------------------------------------------- Customers
export const customersService = {
  list: () => db.list('customers'),
  get: (id) => db.get('customers', id)
}

// ---------------------------------------------------------------- Notifications
export const notificationsService = {
  async list() {
    return (await db.list('notifications')).sort(byNewest)
  },
  async push(data) {
    return db.create('notifications', { ...data, read: false, createdAt: new Date().toISOString() })
  },
  markRead: (id) => db.update('notifications', id, { read: true }),
  async markAllRead(notifications) {
    await Promise.all(notifications.filter((n) => !n.read).map((n) => db.update('notifications', n.id, { read: true })))
  }
}

// ---------------------------------------------------------------- Settings & profile
export const settingsService = {
  get: () => db.getResource('settings'),
  save: (data) => db.saveResource('settings', data)
}

export const profileService = {
  get: () => db.getResource('profile'),
  save: (data) => db.saveResource('profile', data)
}
