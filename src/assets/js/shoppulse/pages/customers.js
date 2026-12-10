/**
 * Customers page — customer records joined with order history to derive
 * lifetime value, order count, last purchase and an RFM-style segment.
 * Clicking a row opens a Bootstrap offcanvas profile.
 */
import { bootShell } from '../core/shell.js'
import { loadStore } from '../services/store.js'
import { breakdown, customerSegment, customerStats } from '../services/analytics.js'
import { DataTable } from '../components/data-table.js'
import { avatar, statusBadge } from '../components/ui.js'
import { emptyState } from '../components/states.js'
import { toast } from '../components/feedback.js'
import { $, bootstrap, debounce, html, mount } from '../utils/dom.js'
import { compactCurrency, currency, date, number, relativeTime } from '../utils/format.js'
import { readQuery, writeQuery } from '../utils/url.js'
import { downloadCsv } from '../utils/csv.js'

const DEFAULTS = { q: '', segment: '', city: '', page: 1, size: 10, sort: 'spent:desc' }
const filters = readQuery(DEFAULTS)
let rows = []
let orders = []

const [sortKey, sortDir] = filters.sort.split(':')
const table = new DataTable('#customers-table', {
  caption: 'Customers',
  pageSize: filters.size,
  page: filters.page,
  sort: { key: sortKey, dir: sortDir },
  columns: [
    {
      key: 'name', label: 'Customer', sortable: true,
      render: (c) => html`<div class="d-flex align-items-center gap-2">${avatar(c.name)}
        <div class="min-w-0"><button type="button" class="btn btn-link p-0 cell-title text-decoration-none text-start" data-open="${c.id}">${c.name}</button>
        <div class="cell-sub text-truncate">${c.email}</div></div></div>`
    },
    { key: 'city', label: 'City', sortable: true, hideBelow: 'md', render: (c) => html`${c.city}<div class="cell-sub">${c.state}</div>` },
    { key: 'orders', label: 'Orders', sortable: true, className: 'text-end', render: (c) => number(c.orders) },
    { key: 'spent', label: 'Lifetime value', sortable: true, className: 'text-end', render: (c) => html`<span class="fw-semibold text-nowrap">${currency(c.spent)}</span>` },
    { key: 'lastOrderAt', label: 'Last order', sortable: true, hideBelow: 'lg', render: (c) => (c.lastOrderAt ? html`<span title="${date(c.lastOrderAt, 'datetime')}">${relativeTime(c.lastOrderAt)}</span>` : '—') },
    { key: 'segment', label: 'Segment', sortable: true, hideBelow: 'sm', sortValue: (c) => ({ vip: 3, regular: 2, new: 1 })[c.segment], render: (c) => statusBadge(c.segment) }
  ],
  searchFn: (c, q) => [c.name, c.email, c.phone, c.city].some((v) => v.toLowerCase().includes(q)),
  onRowClick: (c) => openDrawer(c),
  onChange: ({ page, pageSize, sort }) => {
    Object.assign(filters, { page, size: pageSize, sort })
    writeQuery(filters, DEFAULTS)
  }
})

const predicate = (c) => (!filters.segment || c.segment === filters.segment) && (!filters.city || c.city === filters.city)

function renderStats() {
  const buyers = rows.filter((c) => c.orders > 0)
  const repeat = buyers.filter((c) => c.orders > 1).length
  const vip = rows.filter((c) => c.segment === 'vip').length
  const ltv = buyers.length ? buyers.reduce((s, c) => s + c.spent, 0) / buyers.length : 0
  const tiles = [
    { label: 'Customers', value: number(rows.length), sub: `${buyers.length} have ordered`, icon: 'people', tone: 'primary' },
    { label: 'Repeat rate', value: `${buyers.length ? ((repeat / buyers.length) * 100).toFixed(0) : 0}%`, sub: 'ordered more than once', icon: 'arrow-repeat', tone: 'teal' },
    { label: 'VIP customers', value: number(vip), sub: '₹50K+ spent or 12+ orders', icon: 'gem', tone: 'violet' },
    { label: 'Avg. lifetime value', value: compactCurrency(ltv), sub: 'per paying customer', icon: 'graph-up-arrow', tone: 'accent' }
  ]
  mount('#customer-stats', tiles.map((t) => html`
    <div class="col-6 col-xl-3"><div class="card kpi-card"><div class="card-body">
      <div class="kpi-card__top"><div><p class="kpi-card__label">${t.label}</p><p class="kpi-card__value">${t.value}</p></div>
      <span class="kpi-card__icon icon-tile-${t.tone}"><i class="bi bi-${t.icon}"></i></span></div>
      <div class="kpi-card__footer">${t.sub}</div>
    </div></div></div>`))
}

function renderCities() {
  const cities = breakdown(orders, (o) => o.shippingAddress?.city ?? 'Unknown').slice(0, 7)
  if (!cities.length) return mount('#top-cities', emptyState({ icon: 'geo', title: 'No orders yet' }))
  const max = cities[0].revenue
  mount('#top-cities', html`<ul class="rank-list">
    ${cities.map((c) => html`<li><div class="rank-meta">
        <div class="d-flex justify-content-between"><span class="cell-title">${c.key}</span><span class="rank-value">${compactCurrency(c.revenue)}</span></div>
        <div class="cell-sub">${number(c.orders)} orders</div>
        <div class="progress"><div class="progress-bar" style="width:${(c.revenue / max) * 100}%"></div></div>
      </div></li>`)}
  </ul>`)
}

function renderSegments() {
  const segments = [
    { key: 'vip', label: 'VIP', hint: '₹50K+ lifetime or 12+ orders', color: '#8b5cf6' },
    { key: 'regular', label: 'Regular', hint: '3 or more orders', color: '#5a4bda' },
    { key: 'new', label: 'New', hint: '1–2 orders or none yet', color: '#0ea5e9' }
  ].map((s) => {
    const members = rows.filter((c) => c.segment === s.key)
    return { ...s, count: members.length, revenue: members.reduce((sum, c) => sum + c.spent, 0) }
  })
  const totalRevenue = segments.reduce((sum, s) => sum + s.revenue, 0) || 1
  mount('#segment-mix', html`<ul class="rank-list">
    ${segments.map((s) => html`<li><div class="rank-meta">
        <div class="d-flex justify-content-between align-items-center">
          <button type="button" class="btn btn-link p-0 text-decoration-none" data-segment="${s.key}">${statusBadge(s.key)}</button>
          <span class="rank-value">${number(s.count)} customers</span>
        </div>
        <div class="d-flex justify-content-between cell-sub mt-1"><span>${s.hint}</span><span>${((s.revenue / totalRevenue) * 100).toFixed(0)}% of revenue</span></div>
        <div class="progress"><div class="progress-bar" style="width:${(s.revenue / totalRevenue) * 100}%;background:${s.color}"></div></div>
      </div></li>`)}
  </ul>`)
}

function openDrawer(c) {
  const history = orders.filter((o) => o.customerId === c.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  $('#customer-drawer-title').textContent = c.name
  mount('#customer-drawer-body', html`
    <div class="text-center mb-4">
      ${avatar(c.name, 'lg')}
      <h5 class="mt-3 mb-1">${c.name}</h5>
      <div class="text-muted small mb-2">${c.city}, ${c.state}</div>
      ${statusBadge(c.segment)}
    </div>
    <div class="row g-2 text-center mb-4">
      <div class="col-4"><div class="p-2 rounded-3" style="background:var(--sp-muted-bg)"><div class="fw-bold text-body-emphasis">${number(c.orders)}</div><div class="cell-sub">Orders</div></div></div>
      <div class="col-4"><div class="p-2 rounded-3" style="background:var(--sp-muted-bg)"><div class="fw-bold text-body-emphasis">${compactCurrency(c.spent)}</div><div class="cell-sub">Spent</div></div></div>
      <div class="col-4"><div class="p-2 rounded-3" style="background:var(--sp-muted-bg)"><div class="fw-bold text-body-emphasis">${compactCurrency(c.orders ? c.spent / c.orders : 0)}</div><div class="cell-sub">Avg. order</div></div></div>
    </div>
    <dl class="dl-grid mb-4">
      <dt>Email</dt><dd><a href="mailto:${c.email}">${c.email}</a></dd>
      <dt>Phone</dt><dd>${c.phone}</dd>
      <dt>Customer since</dt><dd>${date(c.joinedAt)}</dd>
      <dt>Newsletter</dt><dd>${c.newsletter ? 'Subscribed' : 'Not subscribed'}</dd>
    </dl>
    <div class="d-flex justify-content-between align-items-center mb-2">
      <h6 class="mb-0">Order history</h6>
      <a class="btn btn-sm btn-primary" href="orders.html?new=1&customer=${c.id}"><i class="bi bi-plus-lg me-1"></i>New order</a>
    </div>
    ${history.length ? html`<div class="list-group list-group-flush">
      ${history.slice(0, 8).map((o) => html`<a class="list-group-item list-group-item-action d-flex justify-content-between align-items-center px-0" href="order-detail.html?id=${o.id}">
        <span><span class="fw-semibold">${o.number}</span><span class="cell-sub d-block">${date(o.createdAt)} · ${o.items.length} item${o.items.length > 1 ? 's' : ''}</span></span>
        <span class="text-end"><span class="fw-semibold d-block">${currency(o.total)}</span>${statusBadge(o.status)}</span>
      </a>`)}
    </div>
    ${history.length > 8 ? html`<a class="small d-block mt-2" href="orders.html?q=${encodeURIComponent(c.email)}">View all ${history.length} orders</a>` : ''}`
    : emptyState({ icon: 'bag', title: 'No orders yet' })}`)
  bootstrap().Offcanvas.getOrCreateInstance('#customer-drawer').show()
}

function initFilters() {
  const search = $('#customers-search')
  search.value = filters.q
  search.addEventListener('input', debounce(() => { filters.q = search.value; table.setQuery(filters.q); writeQuery(filters, DEFAULTS) }, 200))
  ;[['segment', '#filter-segment'], ['city', '#filter-city']].forEach(([key, sel]) => {
    $(sel).addEventListener('change', (e) => { filters[key] = e.target.value; table.setFilter(predicate); writeQuery(filters, DEFAULTS) })
  })
  $('#segment-mix').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-segment]')
    if (!btn) return
    filters.segment = btn.dataset.segment
    $('#filter-segment').value = filters.segment
    table.setFilter(predicate)
    writeQuery(filters, DEFAULTS)
    $('#customers-table').scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  $('#customers-table').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open]')
    if (btn) openDrawer(rows.find((c) => String(c.id) === btn.dataset.open))
  })
  $('#export-customers').addEventListener('click', () => {
    const list = table.getProcessedRows()
    downloadCsv(`shoppulse-customers-${new Date().toISOString().slice(0, 10)}.csv`, [
      { label: 'Name', value: (c) => c.name }, { label: 'Email', value: (c) => c.email }, { label: 'Phone', value: (c) => c.phone },
      { label: 'City', value: (c) => c.city }, { label: 'State', value: (c) => c.state }, { label: 'Orders', value: (c) => c.orders },
      { label: 'Lifetime value', value: (c) => c.spent }, { label: 'Last order', value: (c) => c.lastOrderAt ?? '' }, { label: 'Segment', value: (c) => c.segment }
    ], list)
    toast(`Exported ${number(list.length)} customers`, 'info')
  })
}

async function load() {
  table.setLoading()
  try {
    const store = await loadStore(['customers', 'orders'])
    orders = store.orders
    const stats = customerStats(orders)
    rows = store.customers.map((c) => {
      const s = stats.get(c.id)
      return { ...c, orders: s?.orders ?? 0, spent: s?.spent ?? 0, lastOrderAt: s?.lastOrderAt ?? null, segment: customerSegment(s) }
    })
    const cities = [...new Set(rows.map((c) => c.city))].sort()
    mount('#filter-city', html`<option value="">All cities</option>${cities.map((c) => html`<option>${c}</option>`)}`)
    $('#filter-segment').value = filters.segment
    $('#filter-city').value = filters.city
    if (filters.q) table.setQuery(filters.q)
    table.setFilter(predicate, { resetPage: false })
    table.setRows(rows)
    renderStats()
    renderCities()
    renderSegments()
  } catch (error) {
    console.error(error)
    table.setError(error, load)
  }
}

initFilters()
bootShell().then(load)
