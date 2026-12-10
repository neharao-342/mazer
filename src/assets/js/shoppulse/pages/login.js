/**
 * Login page (UI only). Validates the form and simulates authentication
 * against demo credentials, then redirects to the dashboard. A real
 * integration would POST to an auth endpoint and store a token.
 */
import { STORAGE_KEYS } from '../core/config.js'
import { local, session } from '../utils/storage.js'

const DEMO = { email: 'admin@shoppulse.example', password: 'demo1234' }

const form = document.getElementById('login-form')
const password = form.elements.password
const passwordError = document.getElementById('password-error')

form.addEventListener('input', () => {
  password.setCustomValidity('')
  passwordError.textContent = 'Password must be at least 6 characters.'
})

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  form.classList.add('was-validated')
  if (!form.checkValidity()) return form.querySelector(':invalid')?.focus()

  const btn = document.getElementById('login-submit')
  btn.disabled = true
  btn.querySelector('.spinner-border').classList.remove('d-none')
  await new Promise((r) => setTimeout(r, 600)) // simulate network round-trip

  const email = form.elements.email.value.trim().toLowerCase()
  if (email !== DEMO.email || password.value !== DEMO.password) {
    password.setCustomValidity('invalid')
    passwordError.textContent = 'Email or password is incorrect. Use the demo credentials above.'
    btn.disabled = false
    btn.querySelector('.spinner-border').classList.add('d-none')
    password.focus()
    return
  }

  const storage = form.elements.remember.checked ? local : session
  storage.set(STORAGE_KEYS.session, JSON.stringify({ email, at: new Date().toISOString() }))
  window.location.href = 'index.html'
})
