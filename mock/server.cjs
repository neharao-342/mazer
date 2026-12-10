/**
 * ShopPulse mock REST API (json-server)
 * --------------------------------------
 *   npm run api              → http://localhost:3001/api
 *   npm run api -- --reset   → discard changes and start again from the seed
 *
 * Environment variables:
 *   PORT=3001        port to listen on
 *   API_DELAY=250    artificial latency in ms (shows loading states realistically)
 *
 * The seed file (mock/db.json) is never modified: the server works on a copy
 * in mock/.runtime/db.json so that POST/PATCH/DELETE calls do not create noisy
 * diffs in git.
 */
const fs = require('node:fs')
const path = require('node:path')
const jsonServer = require('json-server')

const PORT = Number(process.env.PORT || 3001)
const DELAY = Number(process.env.API_DELAY ?? 250)
const SEED = path.join(__dirname, 'db.json')
const RUNTIME_DIR = path.join(__dirname, '.runtime')
const RUNTIME_DB = path.join(RUNTIME_DIR, 'db.json')

if (!fs.existsSync(SEED)) {
  console.error('mock/db.json not found. Run `npm run data:generate` first.')
  process.exit(1)
}
fs.mkdirSync(RUNTIME_DIR, { recursive: true })
if (process.argv.includes('--reset') || !fs.existsSync(RUNTIME_DB)) {
  fs.copyFileSync(SEED, RUNTIME_DB)
  console.log('↺  Runtime database initialised from mock/db.json')
}

const server = jsonServer.create()
const router = jsonServer.router(RUNTIME_DB)
const middlewares = jsonServer.defaults({ logger: true, noCors: false })

server.use(middlewares)
server.use(jsonServer.bodyParser)

// Artificial latency so loading states are visible during development
server.use((req, res, next) => (DELAY > 0 ? setTimeout(next, DELAY) : next()))

// Health check
server.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }))

// Basic validation for writes (a real backend would do much more)
server.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && (typeof req.body !== 'object' || Array.isArray(req.body))) {
    return res.status(400).json({ error: 'Request body must be a JSON object' })
  }
  next()
})

server.use('/api', router)
server.get('/', (req, res) => res.redirect('/api'))

server.listen(PORT, () => {
  console.log(`\n🛒  ShopPulse mock API running at http://localhost:${PORT}/api`)
  console.log(`    Collections: categories, products, customers, orders, notifications`)
  console.log(`    Resources:   settings, profile, targets, meta\n`)
})
