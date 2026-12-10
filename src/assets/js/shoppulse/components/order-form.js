/**
 * "Create order" modal form.
 *  - customer / product selects are populated from data
 *  - dynamic line items (add / remove), live totals via the same `buildOrder`
 *    function the service uses, so the preview always matches what is saved
 *  - Bootstrap validation + custom rules (at least one line, stock, discount)
 */
import { buildOrder, CHANNELS, PAYMENT_METHODS } from '../services/analytics.js'
import { ordersService } from '../services/store.js'
import { $, $$, bootstrap, delegate, html, mount } from '../utils/dom.js'
import { currency } from '../utils/format.js'
import { toast } from './feedback.js'

export class OrderForm {
  /**
   * @param {{ modal: string, getData: () => { customers, products, settings, orders }, onCreated: (order) => void }} options
   */
  constructor({ modal, getData, onCreated }) {
    this.modalEl = $(modal)
    this.form = $('form', this.modalEl)
    this.linesEl = $('#line-items', this.modalEl)
    this.getData = getData
    this.onCreated = onCreated
    this.lineSeq = 0
    this.#bind()
  }

  /** Fill selects once data is available. */
  populate() {
    const { customers, products } = this.getData()
    const customerSelect = $('#order-customer', this.form)
    const current = customerSelect.value
    mount(customerSelect, html`<option value="">Select a customer…</option>${[...customers]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => html`<option value="${c.id}">${c.name} — ${c.city}</option>`)}`)
    customerSelect.value = current
    mount('#order-payment', PAYMENT_METHODS.map((m) => html`<option>${m}</option>`))
    mount('#order-channel', CHANNELS.map((c) => html`<option>${c}</option>`))
    this.products = products.filter((p) => p.status === 'active')
    if (!this.linesEl.children.length) this.addLine()
  }

  /** @param {{ customerId?: string|null }} [prefill] */
  open({ customerId } = {}) {
    if (customerId) $('#order-customer', this.form).value = customerId
    bootstrap().Modal.getOrCreateInstance(this.modalEl).show()
  }

  addLine(productId = '', qty = 1) {
    const id = ++this.lineSeq
    const row = document.createElement('div')
    row.className = 'line-row'
    row.dataset.line = id
    row.innerHTML = String(html`
      <div>
        <label class="visually-hidden" for="line-product-${id}">Product</label>
        <select class="form-select form-select-sm" id="line-product-${id}" data-field="productId">
          <option value="">Choose product…</option>
          ${this.products.map((p) => html`<option value="${p.id}" ${String(p.id) === String(productId) ? 'selected' : ''} ${p.stock === 0 ? 'disabled' : ''}>
            ${p.name} · ${currency(p.price)}${p.stock === 0 ? ' (out of stock)' : ` (${p.stock} left)`}</option>`)}
        </select>
        <div class="invalid-feedback">Not enough stock.</div>
      </div>
      <div>
        <label class="visually-hidden" for="line-qty-${id}">Quantity</label>
        <input type="number" class="form-control form-control-sm" id="line-qty-${id}" data-field="qty" min="1" max="99" value="${qty}" inputmode="numeric">
      </div>
      <div class="line-total text-end fw-semibold small pt-1" data-field="total">—</div>
      <button type="button" class="btn btn-sm btn-light" data-remove-line aria-label="Remove item"><i class="bi bi-trash"></i></button>`)
    this.linesEl.appendChild(row)
    this.#recalculate()
  }

  #lines() {
    return $$('[data-line]', this.linesEl).map((row) => ({
      row,
      productId: $('[data-field="productId"]', row).value,
      qty: Number($('[data-field="qty"]', row).value) || 0
    }))
  }

  /** Recompute line totals and the summary; returns the draft order (or null). */
  #recalculate() {
    const { settings } = this.getData()
    const lines = this.#lines()
    lines.forEach(({ row, productId, qty }) => {
      const p = this.products.find((x) => String(x.id) === productId)
      $('[data-field="total"]', row).textContent = p && qty > 0 ? currency(p.price * qty) : '—'
    })
    const discount = Number($('#order-discount', this.form).value) || 0
    let draft = null
    try {
      draft = buildOrder({
        customer: { id: 0 }, lines, products: this.products, discount, settings,
        paymentMethod: 'UPI', channel: 'Website'
      })
    } catch { /* no valid lines yet */ }

    mount('#order-summary', html`
      <tr><td>Subtotal</td><td class="text-end">${currency(draft?.subtotal ?? 0)}</td></tr>
      <tr><td>Discount</td><td class="text-end text-success">− ${currency(draft?.discount ?? 0)}</td></tr>
      <tr><td>Shipping ${draft && draft.shipping === 0 ? html`<span class="badge bg-light-success ms-1">Free</span>` : ''}</td><td class="text-end">${currency(draft?.shipping ?? 0)}</td></tr>
      <tr><td class="text-muted small">Incl. GST (${settings?.taxRate ?? 18}%)</td><td class="text-end text-muted small">${currency(draft?.tax ?? 0)}</td></tr>
      <tr class="total"><td>Total</td><td class="text-end">${currency(draft?.total ?? 0)}</td></tr>`)
    return draft
  }

  #validate() {
    let valid = this.form.checkValidity()
    const lines = this.#lines()
    const used = lines.filter((l) => l.productId && l.qty > 0)
    $('#lines-error', this.form).classList.toggle('d-none', used.length > 0)
    if (!used.length) valid = false

    // Stock check per product (sum across duplicate lines)
    const requested = new Map()
    used.forEach((l) => requested.set(l.productId, (requested.get(l.productId) ?? 0) + l.qty))
    lines.forEach(({ row, productId }) => {
      const select = $('[data-field="productId"]', row)
      const p = this.products.find((x) => String(x.id) === productId)
      const tooMany = p && requested.get(productId) > p.stock
      select.classList.toggle('is-invalid', Boolean(tooMany))
      if (tooMany) valid = false
    })

    const draft = this.#recalculate()
    const discountInput = $('#order-discount', this.form)
    const badDiscount = Number(discountInput.value) < 0 || (draft && Number(discountInput.value) > draft.subtotal)
    discountInput.classList.toggle('is-invalid', Boolean(badDiscount))
    if (badDiscount) valid = false

    this.form.classList.add('was-validated')
    return valid
  }

  #reset() {
    this.form.reset()
    this.form.classList.remove('was-validated')
    this.linesEl.innerHTML = ''
    $('#lines-error', this.form).classList.add('d-none')
    this.addLine()
  }

  #bind() {
    $('#add-line', this.form).addEventListener('click', () => this.addLine())
    delegate(this.linesEl, 'click', '[data-remove-line]', (e, btn) => {
      btn.closest('[data-line]').remove()
      if (!this.linesEl.children.length) this.addLine()
      this.#recalculate()
    })
    this.form.addEventListener('input', () => this.#recalculate())
    this.form.addEventListener('change', () => this.#recalculate())
    this.modalEl.addEventListener('hidden.bs.modal', () => this.#reset())

    this.form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (!this.#validate()) {
        this.form.querySelector(':invalid, .is-invalid')?.focus()
        return
      }
      const data = this.getData()
      const formData = new FormData(this.form)
      const customer = data.customers.find((c) => String(c.id) === formData.get('customerId'))
      const submit = $('#order-submit', this.form)
      submit.disabled = true
      $('.spinner-border', submit).classList.remove('d-none')
      try {
        const order = await ordersService.create({
          customer,
          lines: this.#lines(),
          paymentMethod: formData.get('paymentMethod'),
          channel: formData.get('channel'),
          discount: Number(formData.get('discount')) || 0,
          products: data.products,
          settings: data.settings,
          orders: data.orders
        })
        bootstrap().Modal.getInstance(this.modalEl)?.hide()
        toast(`Order ${order.number} created for ${customer.name}`)
        this.onCreated?.(order)
      } catch (error) {
        console.error(error)
        toast(`Could not create the order: ${error.message}`, 'danger')
      } finally {
        submit.disabled = false
        $('.spinner-border', submit).classList.add('d-none')
      }
    })
  }
}
