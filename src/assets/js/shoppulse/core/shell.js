/**
 * App shell — runs on every admin page.
 * Binds the parts of the layout that are shared between pages to live data:
 *   - signed-in user (profile resource)
 *   - notification bell + dropdown
 *   - active data-source indicator
 *   - store locale / currency (settings resource)
 *   - global search shortcut ("/")
 */
import { getAdapter } from './data-source.js'
import { on } from './events.js'
import { STORAGE_KEYS } from './config.js'
import { notificationsService, profileService, settingsService } from '../services/store.js'
import { $, $$, delegate, html, mount } from '../utils/dom.js'
import { relativeTime, setLocale } from '../utils/format.js'
import { local, session } from '../utils/storage.js'

/** Update the page header (title / subtitle / breadcrumb) from page scripts. */
export function setPageHeader({ title, subtitle, crumb } = {}) {
  if (title !== undefined) $$('[data-bind="page.title"]').forEach((el) => { el.textContent = title })
  if (subtitle !== undefined) $$('[data-bind="page.subtitle"]').forEach((el) => { el.textContent = subtitle })
  if (crumb !== undefined) $$('[data-bind="page.crumb"]').forEach((el) => { el.textContent = crumb })
  if (title) document.title = `${title} · ShopPulse Admin`
}

function bindValue(path, value) {
  $$(`[data-bind="${path}"]`).forEach((el) => { el.textContent = value ?? '' })
  $$(`[data-bind-src="${path}"]`).forEach((el) => { if (value) el.src = value })
}

async function initProfile() {
  try {
    const profile = await profileService.get()
    bindValue('profile.name', profile.name)
    bindValue('profile.role', profile.role)
    bindValue('profile.firstName', profile.name?.split(' ')[0])
    bindValue('profile.avatar', profile.avatar)
  } catch {
    bindValue('profile.name', 'Admin')
  }
}

async function initDataSourceIndicator() {
  const el = $('#source-indicator')
  if (!el) return
  const adapter = await getAdapter()
  el.dataset.source = adapter.name
  $('.label', el).textContent = adapter.name === 'api' ? 'Live · REST API' : 'Static JSON'
  el.title = adapter.name === 'api'
    ? `Connected to ${adapter.baseUrl}`
    : 'Reading data/db.json — changes are saved in this browser'
}

// ---------------- Notifications ----------------

let notifications = []

function renderNotifications() {
  const list = $('#notifications-list')
  const badge = $('#notifications-count')
  if (!list) return
  const unread = notifications.filter((n) => !n.read).length
  badge.textContent = unread > 9 ? '9+' : String(unread)
  badge.classList.toggle('d-none', unread === 0)
  $('#notifications-toggle')?.setAttribute('aria-label', `Notifications (${unread} unread)`)

  mount(list, notifications.length
    ? notifications.slice(0, 8).map((n) => html`
        <a class="dropdown-item notification-item ${n.read ? '' : 'unread'}" href="${n.link || '#'}" data-notification="${n.id}">
          <span class="notification-icon bg-${n.color || 'primary'}"><i class="bi bi-${n.icon || 'bell'}"></i></span>
          <span class="flex-grow-1 min-w-0">
            <p class="notification-title">${n.title}</p>
            <p class="notification-subtitle">${n.message}</p>
            <span class="notification-time">${relativeTime(n.createdAt)}</span>
          </span>
        </a>`)
    : html`<p class="text-center text-muted small py-4 mb-0">You're all caught up 🎉</p>`)
}

async function loadNotifications() {
  try {
    notifications = await notificationsService.list()
  } catch {
    notifications = []
  }
  renderNotifications()
}

function initNotifications() {
  const list = $('#notifications-list')
  if (!list) return
  mount(list, html`<div class="p-3">${[1, 2, 3].map(() => html`<span class="skeleton mb-2" style="height:2.5rem"></span>`)}</div>`)
  loadNotifications()

  delegate(list, 'click', '[data-notification]', (e, el) => {
    const n = notifications.find((x) => String(x.id) === el.dataset.notification)
    if (n && !n.read) notificationsService.markRead(n.id).catch(() => {})
  })
  $('#notifications-read-all')?.addEventListener('click', async (e) => {
    e.stopPropagation()
    await notificationsService.markAllRead(notifications).catch(() => {})
    notifications = notifications.map((n) => ({ ...n, read: true }))
    renderNotifications()
  })
  // Refresh when something else on the page creates a notification (e.g. new order)
  on('data:changed', ({ collection }) => {
    if (collection === 'notifications') loadNotifications()
  })
}

// ---------------- Misc ----------------

function initSearchShortcut() {
  const input = $('#global-search-input')
  if (!input) return
  input.value = new URLSearchParams(window.location.search).get('q') ?? ''
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input, textarea, select, [contenteditable="true"]')
    if (e.key === '/' && !typing) {
      e.preventDefault()
      input.focus()
    }
  })
}

function initLogout() {
  delegate(document, 'click', '[data-action="logout"]', () => {
    session.remove(STORAGE_KEYS.session)
    local.remove(STORAGE_KEYS.session)
  })
}

async function initLocale() {
  try {
    const settings = await settingsService.get()
    setLocale({ locale: settings.locale, currency: settings.currency })
  } catch { /* keep defaults */ }
}

let booted = null

/**
 * Initialise the shell once. Page scripts `await bootShell()` before rendering
 * so locale/currency are applied to their formatting.
 */
export function bootShell() {
  if (!booted) {
    booted = (async () => {
      initSearchShortcut()
      initLogout()
      initNotifications()
      initProfile()
      initDataSourceIndicator()
      await initLocale()
    })()
  }
  return booted
}
