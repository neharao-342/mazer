/**
 * Dashboard page — every widget is computed from orders/products/customers
 * returned by the active data source. Switching the period re-computes the
 * analytics and updates the charts in place (no page reload).
 */
import { bootShell, setPageHeader } from '../core/shell.js'
import { loadStore } from '../services/store.js'
import {
  breakdown, dataAnchor, kpis, rangeFor, revenueSeries, salesByCategory,
  statusCounts, stockStatus, topProducts, ORDER_STATUSES
} from '../services/analytics.js'
import { Chart, PALETTE } from '../components/charts.js'
import { avatar, delta, statusBadge } from '../components/ui.js'
import { bindRetry, emptyState, errorState, skeletonBlock, skeletonLines } from '../components/states.js'
import { $, html, mount } from '../utils/dom.js'
import { compactCurrency, currency, date, number, relativeTime } from '../utils/format.js'

const state = { data: null, period: 30, charts: {}, sparks: [] }

const KPI_DEFS = [
  { key: 'revenue', label: 'Revenue', icon: 'currency-rupee', tone: 'primary', fmt: (v) => compactCurrency(v), full: (v) => currency(v) },
  { key: 'orders', label: 'Orders', icon: 'bag-check', tone: 'accent', fmt: number, full: number },
  { key: 'aov', label: 'Avg. order value', icon: 'receipt', tone: 'teal', fmt: (v) => currency(v), full: (v) => currency(v) },
  { key: 'customers', label: 'Active customers', icon: 'people', tone: 'info', fmt: number, full: number }
]

// ------------------------------------------------------------------ loading

function renderSkeletons() {
  mount('#kpi-row', KPI_DEFS.map(() => html`
    <div class="col-6 col-xl-3"><div class="card kpi-card"><div class="card-body">${skeletonLines(3)}</div></div></div>`))
  ;['#chart-revenue', '#chart-category', '#chart-channels'].forEach((id) => mount(id, skeletonBlock(id === '#chart-revenue' ? 300 : 200)))
  ;['#target-card', '#status-card', '#top-products', '#payment-methods', '#recent-orders', '#stock-alerts', '#activity']
    .forEach((id) => mount(id, html`<div class="p-1">${skeletonLines(4)}</div>`))
}

function renderError(error) {
  mount('#kpi-row', html`<div class="col-12"><div class="card"><div class="card-body">${errorState(error, { title: 'Could not load the dashboard' })}</div></div></div>`)
  bindRetry($('#kpi-row'), init)
}

// ------------------------------------------------------------------ widgets

function renderKpis(result, sparkSeries) {
  state.sparks.forEach((c) => c.destroy())
  state.sparks = []
  mount('#kpi-row', KPI_DEFS.map((def) => html`
    <div class="col-6 col-xl-3">
      <article class="card kpi-card" aria-label="${def.label}">
        <div class="card-body">
          <div class="kpi-card__top">
            <div>
              <p class="kpi-card__label">${def.label}</p>
              <p class="kpi-card__value" title="${def.full(result.current[def.key])}">${def.fmt(result.current[def.key])}</p>
            </div>
            <span class="kpi-card__icon icon-tile-${def.tone}"><i class="bi bi-${def.icon}"></i></span>
          </div>
          <div class="kpi-card__footer">
            ${delta(result.delta[def.key])}
            <span>vs previous ${state.period === 365 ? '12 months' : `${state.period} days`}</span>
          </div>
          <div class="kpi-card__spark d-none d-sm-block" id="spark-${def.key}"></div>
        </div>
      </article>
    </div>`))

  // Sparklines: revenue & orders per bucket
  const spark = { revenue: sparkSeries.revenue, orders: sparkSeries.orders }
  ;['revenue', 'orders'].forEach((key, i) => {
    const el = $(`#spark-${key}`)
    if (!el) return
    state.sparks.push(new Chart(el, {
      chart: { type: 'area', height: 48, sparkline: { enabled: true } },
      series: [{ name: key, data: spark[key] }],
      stroke: { width: 2, curve: 'smooth' },
      colors: [PALETTE[i]],
      fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0 } },
      tooltip: { enabled: false }
    }))
  })
}

function renderRevenueChart(series, granularity) {
  const categories = series.dates.map((d) => (granularity === 'month' ? date(d, 'month') : date(d, 'short')))
  const options = {
    series: [
      { name: 'Revenue', type: 'area', data: series.revenue },
      { name: 'Orders', type: 'column', data: series.orders }
    ],
    xaxis: { categories, tickAmount: Math.min(categories.length, 10), labels: { rotate: 0, hideOverlappingLabels: true }, axisBorder: { show: false }, axisTicks: { show: false } }
  }
  if (state.charts.revenue) return state.charts.revenue.update(options)

  state.charts.revenue = new Chart($('#chart-revenue'), {
    chart: { height: 320, type: 'line', stacked: false },
    stroke: { width: [3, 0], curve: 'smooth' },
    fill: { type: 'solid', opacity: [0.14, 0.85] },
    plotOptions: { bar: { columnWidth: '45%', borderRadius: 3 } },
    colors: [PALETTE[0], `${PALETTE[1]}`],
    yaxis: [
      { labels: { formatter: (v) => compactCurrency(v) } },
      { opposite: true, labels: { formatter: (v) => number(Math.round(v)) } }
    ],
    tooltip: { shared: true, intersect: false, y: { formatter: (v, { seriesIndex }) => (seriesIndex === 0 ? currency(v) : `${number(v)} orders`) } },
    legend: { position: 'top', horizontalAlign: 'right' },
    ...options
  })
}

function renderTarget(current, targets) {
  const target = Math.round((targets.monthlyRevenue / 30) * state.period)
  const pct = target ? Math.min(100, (current.revenue / target) * 100) : 0
  const ordersTarget = Math.round((targets.monthlyOrders / 30) * state.period)
  const ordersPct = ordersTarget ? Math.min(100, (current.orders / ordersTarget) * 100) : 0
  mount('#target-card', html`
    <div class="target-meter mb-4">
      <div class="d-flex justify-content-between align-items-baseline">
        <span class="fw-bold fs-4 text-body-emphasis">${compactCurrency(current.revenue)}</span>
        <span class="text-muted small">of ${compactCurrency(target)}</span>
      </div>
      <div class="progress mt-2" role="progressbar" aria-label="Revenue target progress" aria-valuenow="${pct.toFixed(0)}" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-bar" style="width:${pct}%"></div>
      </div>
      <div class="meta"><span>Revenue</span><span class="fw-semibold">${pct.toFixed(0)}%</span></div>
    </div>
    <div class="target-meter">
      <div class="d-flex justify-content-between align-items-baseline">
        <span class="fw-bold fs-5 text-body-emphasis">${number(current.orders)} orders</span>
        <span class="text-muted small">of ${number(ordersTarget)}</span>
      </div>
      <div class="progress mt-2" role="progressbar" aria-label="Orders target progress" aria-valuenow="${ordersPct.toFixed(0)}" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-bar bg-warning" style="width:${ordersPct}%"></div>
      </div>
      <div class="meta"><span>Orders</span><span class="fw-semibold">${ordersPct.toFixed(0)}%</span></div>
    </div>`)
}

function renderStatus(counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1
  mount('#status-card', html`
    <ul class="legend-list">
      ${ORDER_STATUSES.map((s) => html`
        <li>
          <a href="orders.html?status=${s}" class="text-decoration-none">${statusBadge(s)}</a>
          <span class="d-flex align-items-center gap-2">
            <span class="text-muted small">${((counts[s] / total) * 100).toFixed(0)}%</span>
            <strong class="text-body-emphasis" style="min-width:2.5rem;text-align:right">${number(counts[s])}</strong>
          </span>
        </li>`)}
    </ul>`)
}

function renderCategories(rows) {
  const withSales = rows.filter((r) => r.revenue > 0)
  if (!withSales.length) {
    mount('#chart-category', emptyState({ icon: 'pie-chart', title: 'No sales in this period' }))
    mount('#category-legend', '')
    state.charts.category?.destroy()
    state.charts.category = null
    return
  }
  const options = {
    series: withSales.map((r) => r.revenue),
    labels: withSales.map((r) => r.category.name),
    colors: withSales.map((r) => r.category.color)
  }
  if (state.charts.category) state.charts.category.update(options)
  else {
    state.charts.category = new Chart($('#chart-category'), {
      chart: { type: 'donut', height: 230 },
      legend: { show: false },
      stroke: { width: 2 },
      plotOptions: { pie: { donut: { size: '72%', labels: { show: true, total: { show: true, label: 'Revenue', formatter: (w) => compactCurrency(w.globals.seriesTotals.reduce((a, b) => a + b, 0)) }, value: { formatter: (v) => compactCurrency(Number(v)) } } } } },
      tooltip: { y: { formatter: (v) => currency(v) } },
      ...options
    })
  }
  const total = withSales.reduce((s, r) => s + r.revenue, 0)
  mount('#category-legend', withSales.map((r) => html`
    <li><span><span class="swatch" style="background:${r.category.color}"></span>${r.category.name}</span>
      <span class="fw-semibold">${((r.revenue / total) * 100).toFixed(1)}%</span></li>`))
}

function renderTopProducts(rows, products, categories) {
  if (!rows.length) return mount('#top-products', emptyState({ icon: 'box', title: 'No sales in this period' }))
  const max = rows[0].revenue
  const catOf = (id) => categories.find((c) => c.id === products.find((p) => p.id === id)?.categoryId)
  mount('#top-products', html`<ol class="rank-list">
    ${rows.map((r, i) => html`
      <li>
        <span class="fw-bold text-muted" style="width:1rem">${i + 1}</span>
        <div class="rank-meta">
          <div class="cell-title text-truncate" title="${r.name}">${r.name}</div>
          <div class="cell-sub">${catOf(r.productId)?.name ?? ''} · ${number(r.units)} sold</div>
          <div class="progress"><div class="progress-bar" style="width:${(r.revenue / max) * 100}%;background:${catOf(r.productId)?.color}"></div></div>
        </div>
        <span class="rank-value">${compactCurrency(r.revenue)}</span>
      </li>`)}
  </ol>`)
}

function renderChannels(rows) {
  const options = {
    series: [{ name: 'Revenue', data: rows.map((r) => r.revenue) }],
    xaxis: { categories: rows.map((r) => r.key), tickAmount: 3, labels: { formatter: (v) => compactCurrency(v) } }
  }
  if (state.charts.channels) return state.charts.channels.update(options)
  state.charts.channels = new Chart($('#chart-channels'), {
    chart: { type: 'bar', height: 200 },
    plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: '55%', distributed: true } },
    legend: { show: false },
    colors: [PALETTE[0], PALETTE[1], PALETTE[2]],
    tooltip: { y: { formatter: (v) => currency(v) } },
    ...options
  })
}

function renderPayments(rows) {
  const total = rows.reduce((s, r) => s + r.orders, 0) || 1
  const icons = { UPI: 'phone', Card: 'credit-card', 'Cash on Delivery': 'cash-stack', 'Net Banking': 'bank', Wallet: 'wallet2' }
  mount('#payment-methods', html`<ul class="rank-list">
    ${rows.map((r, i) => html`
      <li>
        <span class="kpi-card__icon icon-tile-${['primary', 'accent', 'teal', 'info', 'violet'][i % 5]}" style="width:2.2rem;height:2.2rem;font-size:1rem"><i class="bi bi-${icons[r.key] ?? 'wallet'}"></i></span>
        <div class="rank-meta"><div class="cell-title">${r.key}</div><div class="cell-sub">${number(r.orders)} orders</div></div>
        <span class="rank-value">${((r.orders / total) * 100).toFixed(0)}%</span>
      </li>`)}
  </ul>`)
}

function renderRecentOrders(orders, customers) {
  const rows = orders.slice(0, 6)
  const cust = new Map(customers.map((c) => [c.id, c]))
  mount('#recent-orders', html`
    <div class="table-responsive">
      <table class="table sp-table">
        <caption class="visually-hidden">Six most recent orders</caption>
        <thead><tr><th scope="col">Order</th><th scope="col">Customer</th><th scope="col" class="d-none d-md-table-cell">Date</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead>
        <tbody>
          ${rows.map((o) => {
            const c = cust.get(o.customerId)
            return html`<tr>
              <td><a class="fw-bold text-nowrap" href="order-detail.html?id=${o.id}">${o.number}</a><div class="cell-sub">${o.items.length} item${o.items.length > 1 ? 's' : ''}</div></td>
              <td><div class="d-flex align-items-center gap-2">${avatar(c?.name ?? '?')}<div class="min-w-0"><div class="cell-title text-truncate">${c?.name ?? 'Unknown'}</div><div class="cell-sub">${c?.city ?? ''}</div></div></div></td>
              <td class="d-none d-md-table-cell text-nowrap">${date(o.createdAt, 'datetime')}</td>
              <td class="fw-semibold text-nowrap">${currency(o.total)}</td>
              <td>${statusBadge(o.status)}</td>
            </tr>`
          })}
        </tbody>
      </table>
    </div>`)
}

function renderStockAlerts(products, settings) {
  const threshold = settings.lowStockThreshold ?? 10
  const alerts = products
    .filter((p) => p.status === 'active' && stockStatus(p, threshold) !== 'in')
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 5)
  if (!alerts.length) return mount('#stock-alerts', emptyState({ icon: 'check2-circle', title: 'Stock levels look healthy' }))
  mount('#stock-alerts', html`<ul class="rank-list">
    ${alerts.map((p) => html`
      <li>
        <div class="rank-meta">
          <a class="cell-title d-block text-truncate text-decoration-none" href="products.html?q=${encodeURIComponent(p.sku)}" title="${p.name}">${p.name}</a>
          <div class="cell-sub">${p.sku} · ${number(p.sold ?? 0)} sold</div>
        </div>
        ${statusBadge(stockStatus(p, threshold))}
        <span class="rank-value" style="min-width:2rem">${p.stock}</span>
      </li>`)}
  </ul>`)
}

function renderActivity(orders, customers, now) {
  const cust = new Map(customers.map((c) => [c.id, c]))
  const events = orders.slice(0, 40)
    .flatMap((o) => o.history.map((h) => ({ ...h, order: o })))
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6)
  const colors = { pending: '#f59e0b', processing: '#5a4bda', shipped: '#0ea5e9', delivered: '#16a34a', cancelled: '#e5484d', refunded: '#8b5cf6' }
  const verbs = { pending: 'placed', processing: 'is being packed', shipped: 'was shipped', delivered: 'was delivered', cancelled: 'was cancelled', refunded: 'was refunded' }
  mount('#activity', html`<ul class="sp-timeline">
    ${events.map((e) => html`
      <li>
        <span class="tl-dot" style="background:${colors[e.status]}"></span>
        <p class="tl-title"><a href="order-detail.html?id=${e.order.id}" class="text-decoration-none">${e.order.number}</a> ${verbs[e.status]}</p>
        <p class="tl-meta">${cust.get(e.order.customerId)?.name ?? ''} · ${relativeTime(e.at, now)}</p>
      </li>`)}
  </ul>`)
}

// ------------------------------------------------------------------ orchestration

function renderAll() {
  const { orders, products, customers, categories, targets, settings } = state.data
  const anchor = dataAnchor(orders)
  const result = kpis(orders, anchor, state.period)
  const granularity = state.period === 365 ? 'month' : 'day'
  const range = state.period === 365
    ? { ...rangeFor(anchor, 365), start: new Date(anchor.getFullYear(), anchor.getMonth() - 11, 1) }
    : result.range
  const series = revenueSeries(orders, range, granularity)

  setPageHeader({
    subtitle: `Data as of ${date(anchor)} · compared with the previous ${state.period === 365 ? '12 months' : `${state.period} days`}`
  })
  mount('#revenue-subtitle', html`${compactCurrency(result.current.revenue)} from ${number(result.current.validOrders)} completed orders · ${date(result.range.start)} – ${date(result.range.end)}`)

  renderKpis(result, series)
  renderRevenueChart(series, granularity)
  renderTarget(result.current, targets)
  renderStatus(statusCounts(orders, result.range))
  renderCategories(salesByCategory(orders, products, categories, result.range))
  renderTopProducts(topProducts(orders, result.range, 5), products, categories)
  renderChannels(breakdown(orders, (o) => o.channel, result.range))
  renderPayments(breakdown(orders, (o) => o.paymentMethod, result.range))
  renderRecentOrders(orders, customers)
  renderStockAlerts(products, settings)
  renderActivity(orders, customers, anchor > new Date() ? anchor : new Date())
}

async function init() {
  renderSkeletons()
  try {
    await bootShell()
    const data = await loadStore(['orders', 'products', 'customers', 'categories', 'targets', 'settings'])
    data.orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    state.data = data
    Object.values(state.charts).forEach((c) => c?.destroy())
    state.charts = {}
    ;['#chart-revenue', '#chart-category', '#chart-channels'].forEach((id) => mount(id, ''))
    renderAll()
  } catch (error) {
    console.error(error)
    renderError(error)
  }
}

$('#period-switch')?.addEventListener('change', (e) => {
  state.period = Number(e.target.value)
  if (state.data) renderAll()
})

init()
