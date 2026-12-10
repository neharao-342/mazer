/**
 * Settings page — forms bound to the `settings` and `profile` resources,
 * auto-saving preference switches, theme selection, and the data-source
 * switcher (REST API ↔ static JSON).
 */
import { bootShell } from '../core/shell.js'
import { config } from '../core/config.js'
import { apiAdapter, getAdapter, getPreferredSource, localAdapter, setPreferredSource } from '../core/data-source.js'
import { ApiAdapter } from '../core/adapters/api-adapter.js'
import { profileService, settingsService } from '../services/store.js'
import { confirmDialog, toast } from '../components/feedback.js'
import { $, $$, html, mount } from '../utils/dom.js'
import { setLocale } from '../utils/format.js'
import { local } from '../utils/storage.js'

let settings = {}
let profile = {}

// ------------------------------------------------------------------ helpers

function fillForm(form, values) {
  for (const el of form.elements) {
    if (!el.name || !(el.name in values)) continue
    el.value = values[el.name]
  }
}

function readForm(form) {
  const out = {}
  for (const el of form.elements) {
    if (!el.name) continue
    out[el.name] = el.type === 'number' ? Number(el.value) : el.value.trim()
  }
  return out
}

async function withBusy(form, task) {
  const btn = form.querySelector('[type="submit"]')
  btn.disabled = true
  btn.querySelector('.spinner-border')?.classList.remove('d-none')
  try {
    await task()
  } finally {
    btn.disabled = false
    btn.querySelector('.spinner-border')?.classList.add('d-none')
  }
}

// ------------------------------------------------------------------ store & profile

function initStoreForm() {
  const form = $('#store-form')
  form.addEventListener('reset', (e) => {
    e.preventDefault()
    fillForm(form, settings)
    form.classList.remove('was-validated')
  })
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    form.elements.gstin.value = form.elements.gstin.value.toUpperCase()
    form.classList.add('was-validated')
    if (!form.checkValidity()) return form.querySelector(':invalid')?.focus()
    withBusy(form, async () => {
      try {
        settings = await settingsService.save({ ...settings, ...readForm(form) })
        setLocale({ locale: settings.locale, currency: settings.currency })
        form.classList.remove('was-validated')
        toast('Store profile saved')
      } catch (error) {
        toast(`Could not save: ${error.message}`, 'danger')
      }
    })
  })
}

function initPreferences() {
  $$('[data-pref]').forEach((input) => {
    input.addEventListener('change', async () => {
      const key = input.dataset.pref
      try {
        settings = await settingsService.save({ ...settings, [key]: input.checked })
        toast(`${input.closest('label').querySelector('.fw-semibold').textContent} notifications ${input.checked ? 'enabled' : 'disabled'}`, 'info')
      } catch (error) {
        input.checked = !input.checked
        toast(`Could not save: ${error.message}`, 'danger')
      }
    })
  })
}

function initProfileForm() {
  const form = $('#profile-form')
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    form.classList.add('was-validated')
    if (!form.checkValidity()) return form.querySelector(':invalid')?.focus()
    withBusy(form, async () => {
      try {
        profile = await profileService.save({ ...profile, ...readForm(form) })
        $$('[data-bind="profile.name"]').forEach((el) => { el.textContent = profile.name })
        $$('[data-bind="profile.role"]').forEach((el) => { el.textContent = profile.role })
        form.classList.remove('was-validated')
        toast('Profile updated')
      } catch (error) {
        toast(`Could not save: ${error.message}`, 'danger')
      }
    })
  })
}

// ------------------------------------------------------------------ appearance

function initAppearance() {
  const stored = local.get('theme')
  const current = stored ?? 'system'
  $$('input[name="theme"]').forEach((r) => {
    r.checked = r.value === current
    r.addEventListener('change', () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      const theme = r.value === 'system' ? (prefersDark ? 'dark' : 'light') : r.value
      if (r.value === 'system') local.remove('theme')
      else local.set('theme', theme)
      document.documentElement.setAttribute('data-bs-theme', theme)
      const toggle = $('#toggle-dark')
      if (toggle) toggle.checked = theme === 'dark'
    })
  })
  // Keep in sync with Mazer's sidebar toggle
  $('#toggle-dark')?.addEventListener('input', (e) => {
    $$('input[name="theme"]').forEach((r) => { r.checked = r.value === (e.target.checked ? 'dark' : 'light') })
  })
}

// ------------------------------------------------------------------ data source

async function initDataSource() {
  $('#ds-api-url').textContent = config.apiBaseUrl
  const preferred = getPreferredSource()
  $$('input[name="source"]').forEach((r) => { r.checked = r.value === preferred })

  const adapter = await getAdapter()
  const badge = $('#ds-active')
  badge.dataset.source = adapter.name
  $('.label', badge).textContent = `Active: ${adapter.label}`

  const renderLocalChanges = () => {
    const count = localAdapter.pendingChangeCount()
    $('#local-changes').textContent = count
      ? `${count} change${count > 1 ? 's' : ''} saved in this browser on top of data/db.json.`
      : 'No local changes — showing the original data/db.json.'
    $('#reset-local').disabled = count === 0
  }
  renderLocalChanges()

  $('#source-form').addEventListener('submit', (e) => {
    e.preventDefault()
    const value = new FormData(e.target).get('source')
    setPreferredSource(value)
    const url = new URL(window.location.href)
    url.searchParams.delete('source')
    url.hash = 'data-source'
    window.history.replaceState(null, '', url)
    window.location.reload()
  })

  $('#test-api').addEventListener('click', async () => {
    const out = $('#test-result')
    mount(out, html`<span class="text-muted"><span class="spinner-border spinner-border-sm me-1"></span>Checking…</span>`)
    const ok = await ApiAdapter.probe(apiAdapter.baseUrl, 2500)
    mount(out, ok
      ? html`<span class="text-success"><i class="bi bi-check-circle-fill me-1"></i>API reachable</span>`
      : html`<span class="text-danger"><i class="bi bi-x-circle-fill me-1"></i>Not reachable — run <code>npm run api</code></span>`)
  })

  $('#reset-local').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Reset demo data?',
      message: 'All orders, products and settings you changed in this browser will be discarded.',
      confirmText: 'Reset data'
    })
    if (!ok) return
    localAdapter.reset()
    toast('Demo data restored — reloading…', 'info')
    setTimeout(() => window.location.reload(), 800)
  })
}

// ------------------------------------------------------------------ scrollspy-lite

function initSectionNav() {
  const links = $$('.settings-nav a')
  const sections = links.map((a) => $(a.getAttribute('href')))
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`))
    })
  }, { rootMargin: '-20% 0px -70% 0px' })
  sections.forEach((s) => s && observer.observe(s))
}

// ------------------------------------------------------------------ init

async function init() {
  initStoreForm()
  initPreferences()
  initProfileForm()
  initAppearance()
  initSectionNav()
  await bootShell()
  initDataSource()
  try {
    ;[settings, profile] = await Promise.all([settingsService.get(), profileService.get()])
    fillForm($('#store-form'), settings)
    fillForm($('#profile-form'), profile)
    if (profile.avatar) $('#profile-avatar').src = profile.avatar
    $$('[data-pref]').forEach((input) => { input.checked = Boolean(settings[input.dataset.pref]); input.disabled = false })
    $$('fieldset[disabled]').forEach((fs) => { fs.disabled = false })
  } catch (error) {
    console.error(error)
    toast(`Could not load settings: ${error.message}`, 'danger')
  }
  if (window.location.hash) $(window.location.hash)?.scrollIntoView()
}

init()
