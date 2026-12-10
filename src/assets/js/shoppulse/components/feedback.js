/**
 * User feedback: Bootstrap toasts and a promise-based confirm dialog.
 */
import { bootstrap, html } from '../utils/dom.js'

const TOAST_ICONS = { success: 'check-circle-fill', danger: 'x-circle-fill', warning: 'exclamation-triangle-fill', info: 'info-circle-fill' }

function toastContainer() {
  let el = document.getElementById('sp-toasts')
  if (!el) {
    el = document.createElement('div')
    el.id = 'sp-toasts'
    el.className = 'toast-container position-fixed bottom-0 end-0 p-3'
    el.setAttribute('aria-live', 'polite')
    document.body.appendChild(el)
  }
  return el
}

/**
 * @param {string} message
 * @param {'success'|'danger'|'warning'|'info'} [type]
 */
export function toast(message, type = 'success') {
  const wrapper = document.createElement('div')
  wrapper.innerHTML = String(html`
    <div class="toast align-items-center border-0 shadow" role="${type === 'danger' ? 'alert' : 'status'}" aria-atomic="true">
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2">
          <i class="bi bi-${TOAST_ICONS[type]} text-${type} fs-5"></i><span>${message}</span>
        </div>
        <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    </div>`)
  const el = wrapper.firstElementChild
  toastContainer().appendChild(el)
  const instance = new (bootstrap().Toast)(el, { delay: 3500 })
  el.addEventListener('hidden.bs.toast', () => el.remove())
  instance.show()
}

/**
 * Promise-based confirmation modal.
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Confirm', variant = 'danger' } = {}) {
  return new Promise((resolve) => {
    const wrapper = document.createElement('div')
    wrapper.innerHTML = String(html`
      <div class="modal fade" tabindex="-1" aria-labelledby="sp-confirm-title" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-sm">
          <div class="modal-content">
            <div class="modal-body text-center p-4">
              <div class="state-icon mb-3 mx-auto d-grid rounded-4 text-${variant}" style="width:3.25rem;height:3.25rem;place-items:center;background:rgba(var(--bs-${variant}-rgb),.12)">
                <i class="bi bi-exclamation-triangle fs-4"></i>
              </div>
              <h5 id="sp-confirm-title" class="mb-2">${title}</h5>
              <p class="text-muted mb-4 small">${message}</p>
              <div class="d-flex gap-2 justify-content-center">
                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-${variant}" data-confirm>${confirmText}</button>
              </div>
            </div>
          </div>
        </div>
      </div>`)
    const el = wrapper.firstElementChild
    document.body.appendChild(el)
    const modal = new (bootstrap().Modal)(el)
    let confirmed = false
    el.querySelector('[data-confirm]').addEventListener('click', () => { confirmed = true; modal.hide() })
    el.addEventListener('hidden.bs.modal', () => { el.remove(); resolve(confirmed) })
    modal.show()
  })
}
