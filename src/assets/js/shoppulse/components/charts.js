/**
 * ApexCharts wrapper with ShopPulse defaults.
 *  - brand palette and typography
 *  - light/dark aware (re-themes automatically when Mazer's toggle is used)
 *  - `update(options)` to re-bind new data without re-creating the chart
 */
import ApexCharts from 'apexcharts'
import { currentTheme, onThemeChange } from '../core/events.js'

export const PALETTE = ['#5a4bda', '#ff7a59', '#14b8a6', '#0ea5e9', '#ec4899', '#f59e0b', '#8b5cf6', '#16a34a']

const themeTokens = (theme) => (theme === 'dark'
  ? { text: '#a3a6c4', grid: '#2e3050', bg: 'transparent', tooltip: 'dark' }
  : { text: '#7a849c', grid: '#eef0f6', bg: 'transparent', tooltip: 'light' })

function baseOptions(theme) {
  const t = themeTokens(theme)
  return {
    chart: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      foreColor: t.text,
      background: t.bg,
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, speed: 350 },
      parentHeightOffset: 0
    },
    colors: PALETTE,
    grid: { borderColor: t.grid, strokeDashArray: 4, padding: { left: 8, right: 8 } },
    dataLabels: { enabled: false },
    legend: { fontWeight: 600, markers: { radius: 12 } },
    tooltip: { theme: t.tooltip },
    theme: { mode: theme },
    states: { hover: { filter: { type: 'darken', value: 0.92 } } }
  }
}

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v)
function merge(target, source) {
  const out = { ...target }
  for (const [k, v] of Object.entries(source ?? {})) {
    out[k] = isObject(v) && isObject(out[k]) ? merge(out[k], v) : v
  }
  return out
}

export class Chart {
  /**
   * @param {HTMLElement} el
   * @param {object} options ApexCharts options (merged over ShopPulse defaults)
   */
  constructor(el, options) {
    this.el = el
    this.options = options
    this.el.innerHTML = ''
    this.chart = new ApexCharts(el, merge(baseOptions(currentTheme()), options))
    this.ready = this.chart.render()
    this.offTheme = onThemeChange((theme) => this.chart.updateOptions(merge(baseOptions(theme), this.options), false, false))
  }

  update(options) {
    this.options = merge(this.options, options)
    return this.chart.updateOptions(options, true, true)
  }

  destroy() {
    this.offTheme()
    this.chart.destroy()
  }
}
