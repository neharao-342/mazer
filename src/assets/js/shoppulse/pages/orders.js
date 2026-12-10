/**
 * Orders page — data-bound table with status tabs, search, filters, date
 * range, URL-synced state, CSV export, delete, and the "Create order" form.
 */
import { bootShell } from '../core/shell.js'
import { loadStore, ordersService } from '../services/store.js'
import { CHANNELS, ORDER_STATUSES, PAYMENT_METHODS, statusCounts } from '../services/analytics.js'
import { DataTable } from '../components/data-table.js'
import { OrderForm } from '../components/order-form.js'
import { confirmDialog, toast } from '../components/feedback.js'
import { avatar, statusBadge } from '../components/ui.js'
import { $, debounce, delegate, html, mount } from '../utils/dom.js'
import { currency, date, number, titleCase } from '../utils/format.js'
import { readQuery, writeQuery } from '../utils/url.js'
import { downloadCsv } from '../utils/csv.js'

const DEFAULTS = { status: 'all', q: '', payment: '', channel: '', from: '', to: '', page: 1, size: 10, sort: 'createdAt:desc' }
const filters = readQuery(DEFAULTS)
const data = { orders: [], customers: [], products: [], settings: {} }
let customerById = new Map()

// ------------------------------------------------------------------ table

const [sortKey, sortDir] = filters.sort.split(':')
const table = new DataTable('#orders-table', {
  caption: 'Orders',
  pageSize: filters.size,
  page: filters.page,
  sort: { key: sortKey, dir: sortDir },
  empty: { icon: 'bag', title: 'No orders yet', message: 'Orders you create will appear here.' },
  columns: [
    {
      key: 'number', label: 'Order', sortable: true, sortValue: (o) => o.id,
      render: (o) => html`<a class="fw-bold text-nowrap" href="order-detail.html?id=${o.id}">${o.number}</a>
        <div class="cell-sub">${o.items.length} item${o.items.length > 1 ? 's' : ''}</div>`
    },
    {
      key: 'customer', label: 'Customer', sortable: true, sortValue: (o) => customerById.get(o.customerId)?.name ?? '',
      render: (o) => {
        const c = customerById.get(o.customerId)
        return html`<div class="d-flex align-items-center gap-2">${avatar(c?.name ?? '?')}
          <div class="min-w-0"><div class="cell-title text-truncate">${c?.name ?? 'Unknown customer'}</div>
          <div class="cell-sub text-truncate">${c?.email ?? ''}</div></div></div>`
      }
    },
    {
      key: 'createdAt', label: 'Date', sortable: true, hideBelow: 'md', sortValue: (o) => o.createdAt,
      render: (o) => html`<div class="text-nowrap">${date(o.createdAt)}</div><div class="cell-sub">${date(o.createdAt, 'time')}</div>`
    },
    { key: 'channel', label: 'Channel', sortable: true, hideBelow: 'xl' },
    {
      key: 'paymentMethod', label: 'Payment', sortable: true, hideBelow: 'lg',
      render: (o) => html`<div class="text-nowrap">${o.paymentMethod}</div><div class="cell-sub">${titleCase(o.paymentStatus)}</div>`
    },
    { key: 'total', label: 'Total', sortable: true, className: 'text-end', render: (o) => html`<span class="fw-semibold text-nowrap">${currency(o.total)}</span>` },
    { key: 'status', label: 'Status', sortable: true, render: (o) => statusBadge(o.status) },
    {
      key: 'actions', label: 'Actions', srOnlyLabel: true, className: 'text-end',
      render: (o) => html`<div class="dropdown">
        <button class="btn btn-sm btn-light" type="button" data-bs-toggle="dropdown" data-bs-popper-config='{"strategy":"fixed"}' aria-expanded="false" aria-label="Actions for ${o.number}"><i class="bi bi-three-dots"></i></button>
        <ul class="dropdown-menu dropdown-menu-end">
          <li><a class="dropdown-item" href="order-detail.html?id=${o.id}"><i class="bi bi-eye me-2"></i>View details</a></li>
          <li><a class="dropdown-item" href="order-detail.html?id=${o.id}&print=1"><i class="bi bi-printer me-2"></i>Print invoice</a></li>
          <li><hr class="dropdown-divider"></li>
          <li><button class="dropdown-item text-danger" type="button" data-delete="${o.id}"><i class="bi bi-trash me-2"></i>Delete</button></li>
        </ul></div>`
    }
  ],
  searchFn: (o, q) => {
    const c = customerById.get(o.customerId)
    return [o.number, c?.name, c?.email, c?.city, o.paymentMethod, ...o.items.map((i) => i.name)]
      .some((v) => v?.toLowerCase().includes(q))
  },
  onRowClick: (o) => { window.location.href = `order-detail.html?id=${o.id}` },
  onChange: ({ page, pageSize, sort }) => {
    Object.assign(filters, { page, size: pageSize, sort })
    writeQuery(filters, DEFAULTS)
  }
})

// ------------------------------------------------------------------ filters

/** Every filter except status (status tabs show counts for this subset). */
function matchesNonStatusFilters(o) {
  if (filters.payment && o.paymentMethod !== filters.payment) return false
  if (filters.channel && o.channel !== filters.channel) return false
  if (filters.from && new Date(o.createdAt) < new Date(`${filters.from}T00:00:00`)) return false
  if (filters.to && new Date(o.createdAt) > new Date(`${filters.to}T23:59:59.999`)) return false
  return true
}

const predicate = (o) => (filters.status === 'all' || o.status === filters.status) && matchesNonStatusFilters(o)

function applyFilters({ resetPage = true } = {}) {
  if (resetPage) filters.page = 1
  table.setFilter(predicate, { resetPage })
  renderTabs()
  const active = filters.payment || filters.channel || filters.from || filters.to || filters.q || filters.status !== 'all'
  $('#clear-filters').classList.toggle('d-none', !active)
  writeQuery(filters, DEFAULTS)
}

function renderTabs() {
  const subset = data.orders.filter(matchesNonStatusFilters)
  const counts = statusCounts(subset)
  const tabs = [['all', 'All orders', subset.length], ...ORDER_STATUSES.map((s) => [s, titleCase(s), counts[s]])]
  mount('#status-tabs', tabs.map(([key, label, count]) => html`
    <button type="button" class="btn ${filters.status === key ? 'active' : ''}" role="tab" aria-selected="${filters.status === key}" data-status="${key}">
      ${label}<span class="count">${number(count)}</span>
    </button>`))
}

function initFilterControls() {
  mount('#filter-payment', html`<option value="">All payments</option>${PAYMENT_METHODS.map((m) => html`<option>${m}</option>`)}`)
  mount('#filter-channel', html`<option value="">All channels</option>${CHANNELS.map((m) => html`<option>${m}</option>`)}`)

  const controls = { payment: '#filter-payment', channel: '#filter-channel', from: '#filter-from', to: '#filter-to' }
  Object.entries(controls).forEach(([key, sel]) => {
    const el = $(sel)
    el.value = filters[key]
    el.addEventListener('change', () => { filters[key] = el.value; applyFilters() })
  })

  const search = $('#orders-search')
  search.value = filters.q
  search.addEventListener('input', debounce(() => {
    filters.q = search.value
    table.setQuery(filters.q)
    applyFilters()
  }, 200))

  delegate($('#status-tabs'), 'click', '[data-status]', (e, btn) => {
    filters.status = btn.dataset.status
    applyFilters()
  })

  $('#clear-filters').addEventListener('click', () => {
    Object.assign(filters, { status: 'all', q: '', payment: '', channel: '', from: '', to: '' })
    Object.values(controls).forEach((sel) => { $(sel).value = '' })
    search.value = ''
    table.setQuery('')
    applyFilters()
  })
}

// ------------------------------------------------------------------ actions

function initActions() {
  delegate($('#orders-table'), 'click', '[data-delete]', async (e, btn) => {
    const order = data.orders.find((o) => String(o.id) === btn.dataset.delete)
    const ok = await confirmDialog({
      title: `Delete ${order.number}?`,
      message: 'This permanently removes the order and its history. This cannot be undone.',
      confirmText: 'Delete order'
    })
    if (!ok) return
    try {
      await ordersService.remove(order.id)
      data.orders = data.orders.filter((o) => o.id !== order.id)
      table.setRows(data.orders)
      renderTabs()
      toast(`${order.number} deleted`)
    } catch (error) {
      toast(`Could not delete: ${error.message}`, 'danger')
    }
  })

  $('#export-csv').addEventListener('click', () => {
    const rows = table.getProcessedRows()
    downloadCsv(`shoppulse-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
      { label: 'Order', value: (o) => o.number },
      { label: 'Date', value: (o) => o.createdAt },
      { label: 'Customer', value: (o) => customerById.get(o.customerId)?.name },
      { label: 'Email', value: (o) => customerById.get(o.customerId)?.email },
      { label: 'City', value: (o) => o.shippingAddress?.city },
      { label: 'Items', value: (o) => o.items.map((i) => `${i.qty}× ${i.name}`).join('; ') },
      { label: 'Subtotal', value: (o) => o.subtotal },
      { label: 'Discount', value: (o) => o.discount },
      { label: 'Shipping', value: (o) => o.shipping },
      { label: 'Total', value: (o) => o.total },
      { label: 'Payment method', value: (o) => o.paymentMethod },
      { label: 'Payment status', value: (o) => o.paymentStatus },
      { label: 'Channel', value: (o) => o.channel },
      { label: 'Status', value: (o) => o.status }
    ], rows)
    toast(`Exported ${number(rows.length)} orders`, 'info')
  })
}

// ------------------------------------------------------------------ init

const orderForm = new OrderForm({
  modal: '#order-modal',
  getData: () => data,
  onCreated: async () => {
    await load()
    filters.status = 'all'
    applyFilters()
  }
})

async function load() {
  table.setLoading()
  try {
    const store = await loadStore(['orders', 'customers', 'products', 'settings'])
    Object.assign(data, store)
    data.orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    customerById = new Map(data.customers.map((c) => [c.id, c]))
    if (filters.q) table.setQuery(filters.q)
    table.setFilter(predicate, { resetPage: false })
    table.setRows(data.orders)
    renderTabs()
    orderForm.populate()
  } catch (error) {
    console.error(error)
    table.setError(error, load)
    mount('#status-tabs', '')
  }
}

async function init() {
  initFilterControls()
  initActions()
  await bootShell()
  await load()
  applyFilters({ resetPage: false })
  if (new URLSearchParams(window.location.search).get('new') === '1') {
    const params = new URLSearchParams(window.location.search)
    orderForm.open({ customerId: params.get('customer') })
    params.delete('new')
    params.delete('customer')
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}`)
  }
}

init()
