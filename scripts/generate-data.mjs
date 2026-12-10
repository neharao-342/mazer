#!/usr/bin/env node
/**
 * ShopPulse — deterministic mock data generator
 * ------------------------------------------------
 * Generates `mock/db.json`, the single source of truth used by:
 *   1. the json-server mock REST API   (npm run api)
 *   2. the static JSON fallback        (served at /data/db.json)
 *
 * The generator is seeded, so running it twice produces identical output.
 * Usage:  node scripts/generate-data.mjs [--seed 42] [--end 2026-12-10]
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT_FILE = resolve(__dirname, '../mock/db.json')

// ---------- CLI args ----------
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]])
    return acc
  }, [])
)
const SEED = Number(args.seed ?? 42)
const END_DATE = new Date(`${args.end ?? '2026-12-10'}T18:00:00+05:30`)
const DAYS = 365

// ---------- Seeded PRNG (mulberry32) ----------
function mulberry32(a) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(SEED)
const between = (min, max) => min + rand() * (max - min)
const int = (min, max) => Math.floor(between(min, max + 1))
const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const weighted = (entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0)
  let r = rand() * total
  for (const [value, w] of entries) {
    if ((r -= w) <= 0) return value
  }
  return entries[entries.length - 1][0]
}
const roundTo = (n, step) => Math.round(n / step) * step
const addMinutes = (d, m) => new Date(d.getTime() + m * 60000)
const iso = (d) => d.toISOString()

// ---------- Catalogue ----------
const categories = [
  { id: 1, name: 'Electronics', slug: 'electronics', icon: 'phone', color: '#5A4BDA' },
  { id: 2, name: 'Fashion', slug: 'fashion', icon: 'bag-heart', color: '#FF7A59' },
  { id: 3, name: 'Home & Kitchen', slug: 'home-kitchen', icon: 'house-heart', color: '#14B8A6' },
  { id: 4, name: 'Beauty & Care', slug: 'beauty', icon: 'droplet-half', color: '#EC4899' },
  { id: 5, name: 'Sports & Fitness', slug: 'sports', icon: 'bicycle', color: '#F59E0B' },
  { id: 6, name: 'Books & Stationery', slug: 'books', icon: 'book', color: '#0EA5E9' }
]

// [name, categoryId, basePrice]
const catalogue = [
  ['Aurora X2 Wireless Earbuds', 1, 2999],
  ['Nimbus 14" Ultrabook', 1, 64999],
  ['Pulse Smartwatch S3', 1, 7499],
  ['Volt 20000mAh Power Bank', 1, 1899],
  ['Echo Mini Bluetooth Speaker', 1, 2499],
  ['Lumen 4K Action Camera', 1, 14999],
  ['Glide Mechanical Keyboard', 1, 4599],
  ['Orbit Noise-Cancelling Headphones', 1, 9999],
  ['Classic Oxford Cotton Shirt', 2, 1499],
  ['Urban Slim-Fit Denim', 2, 2199],
  ['Monsoon Waterproof Jacket', 2, 3499],
  ['Handloom Silk Saree', 2, 6999],
  ['Stride Running Sneakers', 2, 3999],
  ['Everyday Leather Wallet', 2, 899],
  ['Linen Kurta Set', 2, 2499],
  ['Brew Master Coffee Maker', 3, 5499],
  ['Chef Pro Non-Stick Cookware Set', 3, 3999],
  ['Aroma Ceramic Dinner Set (24 pc)', 3, 2799],
  ['PureAir HEPA Air Purifier', 3, 11999],
  ['Cosy Cotton Bedsheet (King)', 3, 1599],
  ['SmartBrew Electric Kettle', 3, 1299],
  ['Vitamin C Glow Serum', 4, 799],
  ['Herbal Hair Care Kit', 4, 1199],
  ['Matte Lipstick Trio', 4, 999],
  ['Sunscreen SPF 50 Gel', 4, 549],
  ['Beard Grooming Kit', 4, 1499],
  ['Ayurvedic Face Wash', 4, 299],
  ['FlexGrip Yoga Mat', 5, 1299],
  ['IronCore Adjustable Dumbbells', 5, 6499],
  ['Trailblazer Cycling Helmet', 5, 2299],
  ['HydroSteel Insulated Bottle', 5, 799],
  ['Smash Pro Badminton Racket', 5, 2699],
  ['Cover Drive English Willow Bat', 5, 8999],
  ['Atomic Habits (Paperback)', 6, 499],
  ['The Psychology of Money', 6, 399],
  ['Premium Dot-Grid Notebook', 6, 349],
  ['Fountain Pen Gift Set', 6, 1299],
  ['Kids Science Activity Box', 6, 1599],
  ['Desk Organiser Bamboo', 6, 899],
  ['Watercolour Artist Kit', 6, 1799]
]

const products = catalogue.map(([name, categoryId, basePrice], i) => {
  const id = i + 1
  const cat = categories.find((c) => c.id === categoryId)
  const price = basePrice
  const costRatio = between(0.48, 0.68)
  return {
    id,
    sku: `${cat.slug.slice(0, 3).toUpperCase()}-${String(1000 + id * 7).padStart(4, '0')}`,
    name,
    categoryId,
    price,
    cost: roundTo(price * costRatio, 1),
    stock: 0, // set after orders are generated
    rating: Number(between(3.6, 4.9).toFixed(1)),
    status: weighted([['active', 92], ['draft', 8]]),
    createdAt: iso(addMinutes(END_DATE, -int(380, 720) * 1440))
  }
})

// Some products sell much more than others (long-tail popularity)
const popularity = products.map(() => Math.pow(rand(), 2.2) * 10 + 0.4)

// ---------- Customers ----------
const firstNames = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Ananya', 'Diya', 'Aadhya', 'Saanvi', 'Pari', 'Anika', 'Navya', 'Myra', 'Sara', 'Kiara',
  'Rohan', 'Kabir', 'Dev', 'Neha', 'Priya', 'Riya', 'Meera', 'Tanvi', 'Nikhil', 'Rahul',
  'Sneha', 'Pooja', 'Kavya', 'Aditi', 'Siddharth', 'Varun', 'Karan', 'Ira', 'Zoya', 'Farhan']
const lastNames = ['Sharma', 'Verma', 'Iyer', 'Reddy', 'Nair', 'Patel', 'Gupta', 'Mehta', 'Kapoor', 'Singh',
  'Menon', 'Joshi', 'Das', 'Bose', 'Kulkarni', 'Chopra', 'Malhotra', 'Rao', 'Pillai', 'Khan']
const cities = [
  ['Bengaluru', 'Karnataka', 14], ['Mumbai', 'Maharashtra', 14], ['New Delhi', 'Delhi', 13],
  ['Hyderabad', 'Telangana', 10], ['Chennai', 'Tamil Nadu', 9], ['Pune', 'Maharashtra', 8],
  ['Kolkata', 'West Bengal', 7], ['Ahmedabad', 'Gujarat', 6], ['Jaipur', 'Rajasthan', 5],
  ['Kochi', 'Kerala', 4], ['Lucknow', 'Uttar Pradesh', 4], ['Chandigarh', 'Chandigarh', 3],
  ['Indore', 'Madhya Pradesh', 3]
]

const usedEmails = new Set()
const customers = Array.from({ length: 72 }, (_, i) => {
  const first = pick(firstNames)
  const last = pick(lastNames)
  let email = `${first}.${last}`.toLowerCase() + '@example.com'
  let n = 2
  while (usedEmails.has(email)) email = `${first}.${last}${n++}`.toLowerCase() + '@example.com'
  usedEmails.add(email)
  const [city, state] = weighted(cities.map((c) => [c, c[2]]))
  return {
    id: i + 1,
    name: `${first} ${last}`,
    email,
    phone: `+91 9${int(100000000, 999999999)}`,
    city,
    state,
    joinedAt: iso(addMinutes(END_DATE, -int(20, 520) * 1440 - int(0, 1440))),
    newsletter: rand() > 0.45
  }
})
// Customer purchase frequency (a few loyal customers buy a lot)
const loyalty = customers.map(() => Math.pow(rand(), 2.6) * 12 + 0.5)

// ---------- Orders ----------
const startDate = addMinutes(END_DATE, -DAYS * 1440)
const paymentMethods = [['UPI', 46], ['Card', 24], ['Cash on Delivery', 18], ['Net Banking', 7], ['Wallet', 5]]
const channels = [['Website', 52], ['Mobile App', 38], ['Marketplace', 10]]

function seasonality(date) {
  const m = date.getMonth() // 0-11
  const d = date.getDate()
  let f = 1
  // Festive season (Navratri / Diwali) spike, year-end sale, summer lull
  if (m === 9) f = 1.65
  if (m === 10) f = d < 15 ? 2.1 : 1.45
  if (m === 11) f = d > 20 ? 1.5 : 1.15
  if (m === 0) f = d < 26 ? 1.05 : 1.3 // Republic Day sale
  if (m === 4 || m === 5) f = 0.82
  if (m === 7 && d >= 10 && d <= 16) f = 1.35 // Independence Day sale
  const dow = date.getDay()
  if (dow === 0 || dow === 6) f *= 1.18
  // gentle business growth over the year
  const progress = (date - startDate) / (END_DATE - startDate)
  return f * (0.85 + progress * 0.4)
}

function statusForAge(ageDays) {
  if (ageDays < 2) return weighted([['pending', 55], ['processing', 40], ['cancelled', 5]])
  if (ageDays < 5) return weighted([['processing', 40], ['shipped', 54], ['cancelled', 6]])
  if (ageDays < 10) return weighted([['shipped', 45], ['delivered', 48], ['cancelled', 5], ['refunded', 2]])
  return weighted([['delivered', 89], ['cancelled', 7], ['refunded', 4]])
}

const FLOW = ['pending', 'processing', 'shipped', 'delivered']
function buildHistory(status, createdAt, paymentMethod) {
  const notes = {
    pending: paymentMethod === 'Cash on Delivery' ? 'Order placed (COD)' : 'Order placed, payment captured',
    processing: 'Packed at Bengaluru fulfilment centre',
    shipped: `Handed over to ${pick(['BlueDart', 'Delhivery', 'Ekart', 'XpressBees'])}`,
    delivered: 'Delivered to customer',
    cancelled: pick(['Cancelled by customer', 'Cancelled — payment failed', 'Cancelled — item out of stock']),
    refunded: 'Refund processed to original payment method'
  }
  const history = []
  let t = createdAt
  const push = (s, gapHours) => {
    t = addMinutes(t, gapHours * 60)
    history.push({ status: s, at: iso(t), note: notes[s] })
  }
  history.push({ status: 'pending', at: iso(createdAt), note: notes.pending })
  if (status === 'cancelled') {
    push('cancelled', between(0.5, 20))
    return history
  }
  const reach = status === 'refunded' ? 'delivered' : status
  const idx = FLOW.indexOf(reach)
  if (idx >= 1) push('processing', between(1, 14))
  if (idx >= 2) push('shipped', between(10, 30))
  if (idx >= 3) push('delivered', between(30, 110))
  if (status === 'refunded') push('refunded', between(48, 140))
  return history
}

const orders = []
const soldCount = new Array(products.length).fill(0)
let orderNo = 10001

for (let day = 0; day < DAYS; day++) {
  const date = addMinutes(startDate, day * 1440)
  const expected = 1.9 * seasonality(date)
  // Poisson-ish number of orders for the day
  let count = 0
  const L = Math.exp(-expected)
  let p = 1
  do { count++; p *= rand() } while (p > L)
  count -= 1

  for (let k = 0; k < count; k++) {
    const createdAt = addMinutes(date, int(8 * 60, 23 * 60 + 30) - 18 * 60)
    if (createdAt > END_DATE) continue
    const customerIdx = weighted(customers.map((c, i) => [i, loyalty[i]]))
    const customer = customers[customerIdx]
    if (new Date(customer.joinedAt) > createdAt) customer.joinedAt = iso(addMinutes(createdAt, -int(30, 2000)))

    const lineCount = weighted([[1, 58], [2, 28], [3, 10], [4, 4]])
    const chosen = new Set()
    const items = []
    while (items.length < lineCount) {
      const pIdx = weighted(products.map((pr, i) => [i, pr.status === 'active' ? popularity[i] : 0.05]))
      if (chosen.has(pIdx)) continue
      chosen.add(pIdx)
      const pr = products[pIdx]
      const qty = pr.price > 5000 ? 1 : weighted([[1, 75], [2, 20], [3, 5]])
      items.push({ productId: pr.id, name: pr.name, sku: pr.sku, qty, unitPrice: pr.price })
    }
    const subtotal = items.reduce((s, it) => s + it.qty * it.unitPrice, 0)
    const discount = rand() < 0.28 ? roundTo(subtotal * pick([0.05, 0.1, 0.15]), 1) : 0
    const shipping = subtotal - discount >= 999 ? 0 : 79
    const taxable = subtotal - discount
    const tax = Math.round(taxable * 0.18 / 1.18) // GST is inclusive in Indian retail pricing
    const total = taxable + shipping

    const ageDays = (END_DATE - createdAt) / 86400000
    const status = statusForAge(ageDays)
    const paymentMethod = weighted(paymentMethods)
    const history = buildHistory(status, createdAt, paymentMethod)
    const paymentStatus =
      status === 'refunded' ? 'refunded'
        : status === 'cancelled' ? (paymentMethod === 'Cash on Delivery' ? 'void' : 'refunded')
          : paymentMethod === 'Cash on Delivery' && status !== 'delivered' ? 'pending' : 'paid'

    if (!['cancelled', 'refunded'].includes(status)) {
      items.forEach((it) => { soldCount[it.productId - 1] += it.qty })
    }

    orders.push({
      id: orderNo,
      number: `SP-${orderNo}`,
      customerId: customer.id,
      items,
      subtotal,
      discount,
      shipping,
      tax,
      total,
      status,
      paymentMethod,
      paymentStatus,
      channel: weighted(channels),
      shippingAddress: { city: customer.city, state: customer.state },
      createdAt: iso(createdAt),
      updatedAt: history[history.length - 1].at,
      history
    })
    orderNo++
  }
}

// ---------- Stock levels (a few deliberately low / out of stock) ----------
products.forEach((p, i) => {
  const r = rand()
  p.stock = r < 0.08 ? 0 : r < 0.22 ? int(1, 9) : int(14, 180)
  p.sold = soldCount[i]
})

// ---------- Notifications ----------
const recent = orders.slice(-40)
const lowStock = products.filter((p) => p.stock > 0 && p.stock < 10)
const outOfStock = products.filter((p) => p.stock === 0)
const notifications = [
  ...recent.filter((o) => o.status === 'pending').slice(-3).map((o) => ({
    type: 'order', icon: 'cart-check', color: 'primary',
    title: `New order ${o.number}`,
    message: `${customers.find((c) => c.id === o.customerId).name} placed an order`,
    link: `order-detail.html?id=${o.id}`, createdAt: o.createdAt
  })),
  ...lowStock.slice(0, 2).map((p) => ({
    type: 'stock', icon: 'exclamation-triangle', color: 'warning',
    title: 'Low stock alert', message: `${p.name} has only ${p.stock} units left`,
    link: `products.html?q=${encodeURIComponent(p.sku)}`, createdAt: iso(addMinutes(END_DATE, -int(60, 900)))
  })),
  ...outOfStock.slice(0, 1).map((p) => ({
    type: 'stock', icon: 'x-octagon', color: 'danger',
    title: 'Out of stock', message: `${p.name} is out of stock`,
    link: `products.html?q=${encodeURIComponent(p.sku)}`, createdAt: iso(addMinutes(END_DATE, -int(900, 2000)))
  })),
  ...recent.filter((o) => o.status === 'refunded').slice(-1).map((o) => ({
    type: 'refund', icon: 'arrow-counterclockwise', color: 'info',
    title: 'Refund processed', message: `${o.number} was refunded`,
    link: `order-detail.html?id=${o.id}`, createdAt: o.updatedAt
  }))
]
  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  .map((n, i) => ({ id: i + 1, read: i > 3, ...n }))

// ---------- Settings & profile ----------
const settings = {
  storeName: 'ShopPulse Store',
  legalName: 'ShopPulse Retail Pvt. Ltd.',
  supportEmail: 'support@shoppulse.example',
  phone: '+91 80 4567 8900',
  address: '42, Residency Road, Bengaluru, Karnataka 560025',
  gstin: '29ABCDE1234F1Z5',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  taxRate: 18,
  freeShippingThreshold: 999,
  lowStockThreshold: 10,
  notifyOnNewOrder: true,
  notifyOnLowStock: true,
  weeklyReport: false
}

const profile = {
  id: 1,
  name: 'Ananya Rao',
  role: 'Store Administrator',
  email: 'ananya.rao@shoppulse.example',
  avatar: 'assets/static/images/faces/2.jpg'
}

const targets = { monthlyRevenue: 600000, monthlyOrders: 120 }

const db = { meta: { generatedAt: iso(END_DATE), seed: SEED, version: 1 }, settings, profile, targets, categories, products, customers, orders, notifications }

mkdirSync(dirname(OUT_FILE), { recursive: true })
writeFileSync(OUT_FILE, JSON.stringify(db, null, 2) + '\n')

const revenue = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status)).reduce((s, o) => s + o.total, 0)
console.log(`✔ Wrote ${OUT_FILE}`)
console.log(`  ${products.length} products · ${customers.length} customers · ${orders.length} orders · revenue ₹${revenue.toLocaleString('en-IN')}`)
