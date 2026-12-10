/**
 * Products page — catalogue CRUD with inventory insights.
 *  - summary tiles (catalogue size, inventory value, low / out of stock)
 *  - table view (DataTable) and card grid view over the same filtered data
 *  - create / edit modal with Bootstrap + custom validation (unique SKU,
 *    cost ≤ price) and live margin preview
 */
import { bootShell } from '../core/shell.js'
import { categoriesService, productsService, settingsService } from '../services/store.js'
import { stockStatus } from '../services/analytics.js'
import { DataTable } from '../components/data-table.js'
import { confirmDialog, toast } from '../components/feedback.js'
import { productThumb, stars, statusBadge } from '../components/ui.js'
import { emptyState } from '../components/states.js'
import { $, $$, bootstrap, debounce, delegate, html, mount } from '../utils/dom.js'
import { compactCurrency, currency, number } from '../utils/format.js'
import { readQuery, writeQuery } from '../utils/url.js'

const DEFAULTS = { q: '', category: '', stock: '', status: '', view: 'table', page: 1, size: 10, sort: 'sold:desc' }
const filters = readQuery(DEFAULTS)
const data = { products: [], categories: [], settings: {} }
let categoryById = new Map()
const threshold = () => data.settings.lowStockThreshold ?? 10

// ------------------------------------------------------------------ table

const actionsMenu = (p) => html`<div class="dropdown">
  <button class="btn btn-sm btn-light" type="button" data-bs-toggle="dropdown" data-bs-popper-config='{"strategy":"fixed"}' aria-expanded="false" aria-label="Actions for ${p.name}"><i class="bi bi-three-dots"></i></button>
  <ul class="dropdown-menu dropdown-menu-end">
    <li><button class="dropdown-item" type="button" data-edit="${p.id}"><i class="bi bi-pencil me-2"></i>Edit</button></li>
    <li><button class="dropdown-item" type="button" data-toggle-status="${p.id}"><i class="bi bi-${p.status === 'active' ? 'eye-slash' : 'eye'} me-2"></i>${p.status === 'active' ? 'Move to draft' : 'Publish'}</button></li>
    <li><hr class="dropdown-divider"></li>
    <li><button class="dropdown-item text-danger" type="button" data-delete="${p.id}"><i class="bi bi-trash me-2"></i>Delete</button></li>
  </ul></div>`

const [sortKey, sortDir] = filters.sort.split(':')
const table = new DataTable('#products-table', {
  caption: 'Products',
  pageSize: filters.size,
  page: filters.page,
  sort: { key: sortKey, dir: sortDir },
  empty: { icon: 'box-seam', title: 'No products yet', message: 'Add your first product to start selling.' },
  columns: [
    {
      key: 'name', label: 'Product', sortable: true,
      render: (p) => html`<div class="d-flex align-items-center gap-3">${productThumb(categoryById.get(p.categoryId))}
        <div class="min-w-0"><div class="cell-title">${p.name}</div><div class="cell-sub">${p.sku}</div></div></div>`
    },
    { key: 'category', label: 'Category', sortable: true, hideBelow: 'lg', sortValue: (p) => categoryById.get(p.categoryId)?.name, render: (p) => categoryById.get(p.categoryId)?.name ?? '—' },
    { key: 'price', label: 'Price', sortable: true, className: 'text-end', render: (p) => html`<span class="fw-semibold text-nowrap">${currency(p.price)}</span><div class="cell-sub text-nowrap">${(((p.price - p.cost) / p.price) * 100).toFixed(0)}% margin</div>` },
    {
      key: 'stock', label: 'Stock', sortable: true,
      render: (p) => html`<div class="d-flex align-items-center gap-2"><span class="fw-semibold" style="min-width:2rem">${number(p.stock)}</span>${statusBadge(stockStatus(p, threshold()))}</div>`
    },
    { key: 'sold', label: 'Sold', sortable: true, hideBelow: 'md', className: 'text-end', render: (p) => number(p.sold ?? 0) },
    { key: 'rating', label: 'Rating', sortable: true, hideBelow: 'xl', render: (p) => stars(p.rating) },
    { key: 'status', label: 'Status', sortable: true, hideBelow: 'sm', render: (p) => statusBadge(p.status) },
    { key: 'actions', label: 'Actions', srOnlyLabel: true, className: 'text-end', render: actionsMenu }
  ],
  searchFn: (p, q) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
  onChange: ({ page, pageSize, sort }) => {
    Object.assign(filters, { page, size: pageSize, sort })
    writeQuery(filters, DEFAULTS)
    renderGrid()
  }
})

const predicate = (p) =>
  (!filters.category || String(p.categoryId) === filters.category) &&
  (!filters.stock || stockStatus(p, threshold()) === filters.stock) &&
  (!filters.status || p.status === filters.status)

// ------------------------------------------------------------------ grid & stats

function renderGrid() {
  const grid = $('#products-grid')
  if (filters.view !== 'grid' || table.status !== 'ready') return
  const rows = table.getProcessedRows()
  if (!rows.length) return mount(grid, emptyState({ icon: 'search', title: 'No matching products' }))
  mount(grid, html`<div class="products-grid">
    ${rows.map((p) => {
      const cat = categoryById.get(p.categoryId)
      return html`<article class="product-card">
        ${productThumb(cat, 'lg')}
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div class="min-w-0"><div class="cell-title">${p.name}</div><div class="cell-sub">${cat?.name} · ${p.sku}</div></div>
          ${actionsMenu(p)}
        </div>
        <div class="d-flex justify-content-between align-items-center mt-auto">
          <span class="fw-bold fs-6 text-body-emphasis">${currency(p.price)}</span>${stars(p.rating)}
        </div>
        <div class="d-flex justify-content-between align-items-center">
          ${statusBadge(stockStatus(p, threshold()))}<span class="cell-sub">${number(p.stock)} in stock · ${number(p.sold ?? 0)} sold</span>
        </div>
      </article>`
    })}
  </div>`)
}

function renderStats() {
  const { products } = data
  const value = products.reduce((s, p) => s + p.stock * p.cost, 0)
  const low = products.filter((p) => stockStatus(p, threshold()) === 'low').length
  const out = products.filter((p) => stockStatus(p, threshold()) === 'out').length
  const active = products.filter((p) => p.status === 'active').length
  const tiles = [
    { label: 'Products', value: number(products.length), sub: `${active} active · ${products.length - active} draft`, icon: 'box-seam', tone: 'primary' },
    { label: 'Inventory value', value: compactCurrency(value), sub: 'at cost price', icon: 'safe', tone: 'teal' },
    { label: 'Low stock', value: number(low), sub: `below ${threshold()} units`, icon: 'exclamation-triangle', tone: 'warning', filter: 'low' },
    { label: 'Out of stock', value: number(out), sub: 'needs restocking', icon: 'x-octagon', tone: 'danger', filter: 'out' }
  ]
  mount('#inventory-stats', tiles.map((t) => html`
    <div class="col-6 col-xl-3">
      <div class="card kpi-card">
        <div class="card-body">
          <div class="kpi-card__top">
            <div><p class="kpi-card__label">${t.label}</p><p class="kpi-card__value">${t.value}</p></div>
            <span class="kpi-card__icon icon-tile-${t.tone}"><i class="bi bi-${t.icon}"></i></span>
          </div>
          <div class="kpi-card__footer">${t.filter
            ? html`<button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" data-stock-filter="${t.filter}">${t.sub} <i class="bi bi-arrow-right-short"></i></button>`
            : t.sub}</div>
        </div>
      </div>
    </div>`))
}

function refresh() {
  table.setRows(data.products)
  renderStats()
  renderGrid()
}

// ------------------------------------------------------------------ form

const modalEl = $('#product-modal')
const form = $('#product-form')

function openForm(product = null) {
  form.reset()
  form.classList.remove('was-validated')
  $$('.is-invalid', form).forEach((el) => el.classList.remove('is-invalid'))
  $('#product-modal-title').textContent = product ? `Edit ${product.name}` : 'Add product'
  $('.label', $('#product-submit')).textContent = product ? 'Save changes' : 'Add product'
  form.elements.id.value = product?.id ?? ''
  form.elements.name.value = product?.name ?? ''
  form.elements.sku.value = product?.sku ?? ''
  form.elements.categoryId.value = product?.categoryId ?? data.categories[0]?.id ?? ''
  form.elements.price.value = product?.price ?? ''
  form.elements.cost.value = product?.cost ?? ''
  form.elements.stock.value = product?.stock ?? 0
  form.elements.active.checked = (product?.status ?? 'active') === 'active'
  updateMargin()
  bootstrap().Modal.getOrCreateInstance(modalEl).show()
}

function updateMargin() {
  const price = Number(form.elements.price.value)
  const cost = Number(form.elements.cost.value)
  const box = $('#margin-preview')
  if (!price || form.elements.cost.value === '') {
    box.className = 'alert alert-light-primary mb-0 py-2 small'
    box.textContent = 'Enter price and cost to see the margin.'
    return
  }
  const margin = ((price - cost) / price) * 100
  box.className = `alert ${margin < 0 ? 'alert-light-danger' : margin < 20 ? 'alert-light-warning' : 'alert-light-success'} mb-0 py-2 small`
  box.textContent = `Profit per unit ${currency(price - cost)} · margin ${margin.toFixed(1)}%${margin < 20 && margin >= 0 ? ' — below the 20% guideline' : ''}`
}

/** Custom rules on top of HTML5 constraints. */
function validateForm() {
  const { sku, price, cost, id } = form.elements
  sku.value = sku.value.trim().toUpperCase()
  const duplicate = data.products.some((p) => p.sku === sku.value && String(p.id) !== id.value)
  sku.setCustomValidity(duplicate ? 'duplicate' : '')
  $('#sku-error').textContent = duplicate ? 'Another product already uses this SKU.' : 'Use the format ABC-1234.'
  cost.setCustomValidity(Number(cost.value) > Number(price.value) ? 'cost>price' : '')
  form.classList.add('was-validated')
  return form.checkValidity()
}

let formReady = false
function initForm() {
  if (formReady) return
  formReady = true
  mount('#product-category', data.categories.map((c) => html`<option value="${c.id}">${c.name}</option>`))
  form.addEventListener('input', (e) => {
    if (['price', 'cost'].includes(e.target.name)) updateMargin()
    if (form.classList.contains('was-validated')) validateForm()
  })
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!validateForm()) {
      form.querySelector(':invalid')?.focus()
      return
    }
    const f = form.elements
    const payload = {
      name: f.name.value.trim(),
      sku: f.sku.value,
      categoryId: Number(f.categoryId.value),
      price: Number(f.price.value),
      cost: Number(f.cost.value),
      stock: Number(f.stock.value),
      status: f.active.checked ? 'active' : 'draft'
    }
    const submit = $('#product-submit')
    submit.disabled = true
    $('.spinner-border', submit).classList.remove('d-none')
    try {
      if (f.id.value) {
        const updated = await productsService.update(f.id.value, payload)
        data.products = data.products.map((p) => (p.id === updated.id ? updated : p))
        toast(`${updated.name} updated`)
      } else {
        const created = await productsService.create(payload)
        data.products = [created, ...data.products]
        toast(`${created.name} added to the catalogue`)
      }
      bootstrap().Modal.getInstance(modalEl)?.hide()
      refresh()
    } catch (error) {
      toast(`Could not save: ${error.message}`, 'danger')
    } finally {
      submit.disabled = false
      $('.spinner-border', submit).classList.add('d-none')
    }
  })
}

// ------------------------------------------------------------------ events

function initEvents() {
  const page = $('.page-content')
  $('#add-product').addEventListener('click', () => openForm())

  delegate(page, 'click', '[data-edit]', (e, btn) => openForm(data.products.find((p) => String(p.id) === btn.dataset.edit)))

  delegate(page, 'click', '[data-toggle-status]', async (e, btn) => {
    const product = data.products.find((p) => String(p.id) === btn.dataset.toggleStatus)
    const status = product.status === 'active' ? 'draft' : 'active'
    try {
      const updated = await productsService.update(product.id, { status })
      data.products = data.products.map((p) => (p.id === updated.id ? updated : p))
      refresh()
      toast(`${updated.name} is now ${status === 'active' ? 'active' : 'a draft'}`)
    } catch (error) {
      toast(error.message, 'danger')
    }
  })

  delegate(page, 'click', '[data-delete]', async (e, btn) => {
    const product = data.products.find((p) => String(p.id) === btn.dataset.delete)
    const ok = await confirmDialog({ title: `Delete ${product.name}?`, message: 'The product will be removed from the catalogue. Past orders keep their line items.', confirmText: 'Delete product' })
    if (!ok) return
    try {
      await productsService.remove(product.id)
      data.products = data.products.filter((p) => p.id !== product.id)
      refresh()
      toast(`${product.name} deleted`)
    } catch (error) {
      toast(error.message, 'danger')
    }
  })

  delegate(page, 'click', '[data-stock-filter]', (e, btn) => {
    filters.stock = btn.dataset.stockFilter
    $('#filter-stock').value = filters.stock
    applyFilters()
  })

  const controls = { category: '#filter-category', stock: '#filter-stock', status: '#filter-status' }
  Object.entries(controls).forEach(([key, sel]) => {
    $(sel).value = filters[key]
    $(sel).addEventListener('change', (e) => { filters[key] = e.target.value; applyFilters() })
  })

  const search = $('#products-search')
  search.value = filters.q
  search.addEventListener('input', debounce(() => { filters.q = search.value; table.setQuery(filters.q); applyFilters() }, 200))

  $(`#view-${filters.view}`).checked = true
  $$('input[name="view"]').forEach((r) => r.addEventListener('change', () => { filters.view = r.value; applyView() }))
}

function applyFilters() {
  table.setFilter(predicate)
  writeQuery(filters, DEFAULTS)
  renderGrid()
}

function applyView() {
  const grid = filters.view === 'grid'
  $('#products-grid').classList.toggle('d-none', !grid)
  // In grid view the table still drives filtering/sorting but only its footer
  // (pagination) is hidden; the grid shows all filtered products.
  $('#products-table').classList.toggle('d-none', grid)
  writeQuery(filters, DEFAULTS)
  renderGrid()
}

// ------------------------------------------------------------------ init

async function load() {
  table.setLoading()
  try {
    const [products, categories, settings] = await Promise.all([productsService.list(), categoriesService.list(), settingsService.get()])
    Object.assign(data, { products, categories, settings })
    categoryById = new Map(categories.map((c) => [c.id, c]))
    mount('#filter-category', html`<option value="">All categories</option>${categories.map((c) => html`<option value="${c.id}">${c.name}</option>`)}`)
    $('#filter-category').value = filters.category
    if (filters.q) table.setQuery(filters.q)
    table.setFilter(predicate, { resetPage: false })
    refresh()
    initForm()
  } catch (error) {
    console.error(error)
    table.setError(error, load)
  }
}

initEvents()
applyView()
bootShell().then(load)
