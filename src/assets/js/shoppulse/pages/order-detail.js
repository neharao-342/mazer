/**
 * Order detail page — reads `?id=` from the URL, renders the order, and lets
 * the admin move it through the workflow (pending → processing → shipped →
 * delivered, with cancel/refund branches). `?print=1` opens the print dialog.
 */
import { bootShell, setPageHeader } from '../core/shell.js'
import { categoriesService, customersService, ordersService, productsService, settingsService } from '../services/store.js'
import { customerStats, customerSegment, nextStatuses } from '../services/analytics.js'
import { avatar, productThumb, statusBadge } from '../components/ui.js'
import { bindRetry, emptyState, errorState, skeletonLines } from '../components/states.js'
import { toast } from '../components/feedback.js'
import { $, bootstrap, delegate, html, mount } from '../utils/dom.js'
import { currency, date, number, relativeTime, titleCase } from '../utils/format.js'
import { getParam } from '../utils/url.js'

const ACTION_META = {
  processing: { label: 'Mark as processing', icon: 'box-seam', variant: 'primary' },
  shipped: { label: 'Mark as shipped', icon: 'truck', variant: 'primary' },
  delivered: { label: 'Mark as delivered', icon: 'check2-circle', variant: 'success' },
  cancelled: { label: 'Cancel order', icon: 'x-circle', variant: 'danger' },
  refunded: { label: 'Refund order', icon: 'arrow-counterclockwise', variant: 'danger' }
}
const TIMELINE_COLORS = { pending: '#f59e0b', processing: '#5a4bda', shipped: '#0ea5e9', delivered: '#16a34a', cancelled: '#e5484d', refunded: '#8b5cf6' }

const ctx = { order: null, customer: null, products: [], categories: [], settings: {}, customerOrders: [], pendingStatus: null }

function renderSkeleton() {
  ;['#order-items', '#order-timeline', '#order-customer', '#order-payment'].forEach((id) => mount(id, html`<div class="p-3">${skeletonLines(4)}</div>`))
}

function renderStatusMenu() {
  const { order } = ctx
  const next = nextStatuses(order.status)
  mount('#order-status-badge', statusBadge(order.status))
  if (!next.length) {
    mount('#status-menu', html`<button class="btn btn-light" disabled title="This order is closed"><i class="bi bi-lock me-1"></i>${titleCase(order.status)}</button>`)
    return
  }
  mount('#status-menu', html`
    <button class="btn btn-primary dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">
      <i class="bi bi-arrow-repeat me-1"></i>Update status
    </button>
    <ul class="dropdown-menu dropdown-menu-end">
      ${next.map((s) => html`<li><button class="dropdown-item ${ACTION_META[s].variant === 'danger' ? 'text-danger' : ''}" type="button" data-next-status="${s}">
        <i class="bi bi-${ACTION_META[s].icon} me-2"></i>${ACTION_META[s].label}</button></li>`)}
    </ul>`)
}

function renderItems() {
  const { order, products, categories } = ctx
  const catFor = (productId) => categories.find((c) => c.id === products.find((p) => p.id === productId)?.categoryId)
  mount('#order-items', html`
    <div class="table-responsive">
      <table class="table sp-table">
        <caption class="visually-hidden">Order items</caption>
        <thead><tr><th scope="col">Product</th><th scope="col" class="text-center">Qty</th><th scope="col" class="text-end d-none d-sm-table-cell">Unit price</th><th scope="col" class="text-end">Total</th></tr></thead>
        <tbody>
          ${order.items.map((i) => html`<tr>
            <td><div class="d-flex align-items-center gap-3">${productThumb(catFor(i.productId))}
              <div class="min-w-0"><div class="cell-title">${i.name}</div><div class="cell-sub">${i.sku}</div></div></div></td>
            <td class="text-center">${i.qty}</td>
            <td class="text-end d-none d-sm-table-cell text-nowrap">${currency(i.unitPrice)}</td>
            <td class="text-end fw-semibold text-nowrap">${currency(i.unitPrice * i.qty)}</td>
          </tr>`)}
        </tbody>
      </table>
    </div>
    <div class="d-flex justify-content-end p-3 p-md-4">
      <table class="table summary-table mb-0" style="max-width:340px">
        <tr><td>Subtotal</td><td class="text-end">${currency(order.subtotal)}</td></tr>
        ${order.discount ? html`<tr><td>Discount</td><td class="text-end text-success">− ${currency(order.discount)}</td></tr>` : ''}
        <tr><td>Shipping</td><td class="text-end">${order.shipping ? currency(order.shipping) : 'Free'}</td></tr>
        <tr><td class="text-muted small">Incl. GST</td><td class="text-end text-muted small">${currency(order.tax)}</td></tr>
        <tr class="total"><td>Total</td><td class="text-end">${currency(order.total)}</td></tr>
      </table>
    </div>`)
}

function renderTimeline() {
  const history = [...(ctx.order.history ?? [])].reverse()
  mount('#order-timeline', html`<ul class="sp-timeline">
    ${history.map((h) => html`<li>
      <span class="tl-dot" style="background:${TIMELINE_COLORS[h.status] ?? '#5a4bda'}"></span>
      <p class="tl-title">${titleCase(h.status)} <span class="fw-normal text-muted">· ${h.note ?? ''}</span></p>
      <p class="tl-meta">${date(h.at, 'datetime')} (${relativeTime(h.at)})</p>
    </li>`)}
  </ul>`)
}

function renderCustomer() {
  const { customer, customerOrders } = ctx
  if (!customer) return mount('#order-customer', emptyState({ icon: 'person-x', title: 'Customer record not found' }))
  const stat = customerStats(customerOrders).get(customer.id)
  mount('#order-customer', html`
    <div class="d-flex align-items-center gap-3 mb-3">
      ${avatar(customer.name, 'lg')}
      <div class="min-w-0">
        <div class="cell-title fs-6">${customer.name}</div>
        <div class="mt-1">${statusBadge(customerSegment(stat))}</div>
      </div>
    </div>
    <dl class="dl-grid">
      <dt>Email</dt><dd><a href="mailto:${customer.email}">${customer.email}</a></dd>
      <dt>Phone</dt><dd>${customer.phone}</dd>
      <dt>Orders</dt><dd>${number(stat?.orders ?? 0)}</dd>
      <dt>Lifetime</dt><dd>${currency(stat?.spent ?? 0)}</dd>
      <dt>Since</dt><dd>${date(customer.joinedAt)}</dd>
    </dl>
    <a href="customers.html?q=${encodeURIComponent(customer.email)}" class="btn btn-sm btn-light w-100 mt-3">View customer profile</a>`)
}

function renderPayment() {
  const { order } = ctx
  mount('#order-payment', html`
    <dl class="dl-grid">
      <dt>Method</dt><dd>${order.paymentMethod}</dd>
      <dt>Payment</dt><dd>${statusBadge(order.paymentStatus)}</dd>
      <dt>Channel</dt><dd>${order.channel}</dd>
      <dt>Ship to</dt><dd>${order.shippingAddress?.city}, ${order.shippingAddress?.state}</dd>
      <dt>Updated</dt><dd>${relativeTime(order.updatedAt)}</dd>
    </dl>`)
}

function renderInvoiceHeader() {
  const { settings, order, customer } = ctx
  mount('#invoice-header', html`
    <div class="d-flex justify-content-between">
      <div><h4 class="mb-1">${settings.legalName ?? settings.storeName}</h4>
        <div class="small">${settings.address}<br>GSTIN: ${settings.gstin} · ${settings.supportEmail}</div></div>
      <div class="text-end"><h4 class="mb-1">Tax invoice</h4>
        <div class="small">Invoice for ${order.number}<br>Date: ${date(order.createdAt)}<br>Bill to: ${customer?.name ?? ''}</div></div>
    </div>`)
}

function renderAll() {
  const { order } = ctx
  setPageHeader({
    title: `Order ${order.number}`,
    crumb: order.number,
    subtitle: `Placed ${date(order.createdAt, 'datetime')} via ${order.channel} · ${order.items.length} item${order.items.length > 1 ? 's' : ''}`
  })
  renderStatusMenu()
  renderItems()
  renderTimeline()
  renderCustomer()
  renderPayment()
  renderInvoiceHeader()
  $('#print-invoice').disabled = false
}

// ------------------------------------------------------------------ status update

function initStatusUpdate() {
  const modalEl = $('#status-modal')
  const note = $('#status-note')
  delegate(document, 'click', '[data-next-status]', (e, btn) => {
    ctx.pendingStatus = btn.dataset.nextStatus
    const meta = ACTION_META[ctx.pendingStatus]
    $('#status-modal-title').textContent = meta.label
    mount('#status-modal-text', html`Move <strong>${ctx.order.number}</strong> from ${statusBadge(ctx.order.status)} to ${statusBadge(ctx.pendingStatus)}?
      ${['cancelled', 'refunded'].includes(ctx.pendingStatus) ? html`<br><span class="small text-muted">Items will be returned to stock.</span>` : ''}`)
    const submit = $('#status-submit')
    submit.className = `btn btn-${meta.variant}`
    note.value = ''
    $('#status-note-count').textContent = '0'
    bootstrap().Modal.getOrCreateInstance(modalEl).show()
  })
  note.addEventListener('input', () => { $('#status-note-count').textContent = String(note.value.length) })

  $('#status-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const submit = $('#status-submit')
    submit.disabled = true
    $('.spinner-border', submit).classList.remove('d-none')
    try {
      ctx.order = await ordersService.updateStatus(ctx.order, ctx.pendingStatus, note.value.trim())
      bootstrap().Modal.getInstance(modalEl)?.hide()
      toast(`${ctx.order.number} is now ${ctx.order.status}`)
      renderAll()
    } catch (error) {
      toast(error.message, 'danger')
    } finally {
      submit.disabled = false
      $('.spinner-border', submit).classList.add('d-none')
    }
  })
}

// ------------------------------------------------------------------ init

async function load() {
  renderSkeleton()
  const id = getParam('id')
  if (!id) {
    mount('#order-items', emptyState({ icon: 'search', title: 'No order selected', action: '<a class="btn btn-sm btn-primary" href="orders.html">Browse orders</a>' }))
    return
  }
  try {
    const [order, products, categories, settings] = await Promise.all([
      ordersService.get(id), productsService.list(), categoriesService.list(), settingsService.get()
    ])
    const [customer, allOrders] = await Promise.all([
      customersService.get(order.customerId).catch(() => null),
      ordersService.list()
    ])
    Object.assign(ctx, { order, customer, products, categories, settings, customerOrders: allOrders.filter((o) => o.customerId === order.customerId) })
    renderAll()
    if (getParam('print') === '1') setTimeout(() => window.print(), 400)
  } catch (error) {
    const notFound = error.status === 404
    if (!notFound) console.error(error)
    setPageHeader({ title: notFound ? 'Order not found' : 'Order details', subtitle: notFound ? `There is no order with id "${id}".` : '' })
    mount('#order-items', notFound
      ? emptyState({ icon: 'bag-x', title: 'Order not found', message: 'It may have been deleted.', action: '<a class="btn btn-sm btn-primary" href="orders.html">Back to orders</a>' })
      : errorState(error))
    bindRetry($('#order-items'), load)
    ;['#order-timeline', '#order-customer', '#order-payment'].forEach((sel) => mount(sel, ''))
  }
}

$('#print-invoice').addEventListener('click', () => window.print())
initStatusUpdate()
bootShell().then(load)
