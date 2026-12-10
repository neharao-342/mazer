/**
 * DataTable — a small, dependency-free table component.
 *
 *  const table = new DataTable('#orders-table', {
 *    columns: [{ key: 'number', label: 'Order', sortable: true, render: (row) => html`…` }],
 *    searchFn: (row, q) => row.number.includes(q),
 *    onRowClick: (row) => …,
 *  })
 *  table.setRows(rows)
 *
 * Features: sorting (with aria-sort), free-text search, external filter
 * predicate, pagination, page-size selector, loading / empty / error states,
 * responsive columns (`hideBelow: 'md'`), and change callbacks for URL sync.
 */
import { $, delegate, html, mount } from '../utils/dom.js'
import { number } from '../utils/format.js'
import { bindRetry, emptyState, errorState, skeletonRows } from './states.js'

const HIDE_CLASS = { sm: 'd-none d-sm-table-cell', md: 'd-none d-md-table-cell', lg: 'd-none d-lg-table-cell', xl: 'd-none d-xl-table-cell' }

/**
 * @typedef {Object} Column
 * @property {string} key
 * @property {string} label
 * @property {boolean} [sortable]
 * @property {(row: any) => any} [sortValue]
 * @property {(row: any) => any} [render]
 * @property {string} [className]
 * @property {'sm'|'md'|'lg'|'xl'} [hideBelow]
 * @property {boolean} [srOnlyLabel]
 */

export class DataTable {
  /**
   * @param {string|HTMLElement} root
   * @param {{
   *   columns: Column[], rowKey?: string, pageSize?: number, pageSizes?: number[],
   *   searchFn?: (row: any, query: string) => boolean, sort?: { key: string, dir: 'asc'|'desc' },
   *   page?: number, onRowClick?: (row: any, event: Event) => void, onChange?: (state: object) => void,
   *   empty?: object, caption?: string
   * }} options
   */
  constructor(root, options) {
    this.root = typeof root === 'string' ? $(root) : root
    this.options = { rowKey: 'id', pageSize: 10, pageSizes: [10, 25, 50, 100], ...options }
    this.rows = []
    this.query = ''
    this.filter = () => true
    this.sort = options.sort ?? null
    this.page = options.page ?? 1
    this.pageSize = this.options.pageSize
    this.status = 'loading'
    this.error = null
    this.#bindEvents()
    this.render()
  }

  // ---------------- public API ----------------

  setRows(rows) {
    this.rows = rows
    this.status = 'ready'
    this.render()
    return this
  }

  setLoading() {
    this.status = 'loading'
    this.render()
    return this
  }

  setError(error, onRetry) {
    this.status = 'error'
    this.error = error
    this.render()
    bindRetry(this.root, onRetry)
    return this
  }

  setQuery(query) {
    this.query = query.trim().toLowerCase()
    this.page = 1
    this.render()
    return this
  }

  /** @param {(row: any) => boolean} predicate */
  setFilter(predicate, { resetPage = true } = {}) {
    this.filter = predicate
    if (resetPage) this.page = 1
    this.render()
    return this
  }

  /** Rows after search + filter + sort (all pages) — used for CSV export. */
  getProcessedRows() {
    const { searchFn, columns } = this.options
    let rows = this.rows.filter(this.filter)
    if (this.query && searchFn) rows = rows.filter((r) => searchFn(r, this.query))
    if (this.sort) {
      const col = columns.find((c) => c.key === this.sort.key)
      const get = col?.sortValue ?? ((r) => r[this.sort.key])
      const dir = this.sort.dir === 'desc' ? -1 : 1
      rows = [...rows].sort((a, b) => {
        const va = get(a), vb = get(b)
        if (va === vb) return 0
        if (va === null || va === undefined) return 1
        if (vb === null || vb === undefined) return -1
        return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir
      })
    }
    return rows
  }

  get state() {
    return { page: this.page, pageSize: this.pageSize, sort: this.sort ? `${this.sort.key}:${this.sort.dir}` : '' }
  }

  // ---------------- rendering ----------------

  render() {
    const { columns, caption } = this.options
    const processed = this.status === 'ready' ? this.getProcessedRows() : []
    const total = processed.length
    const pages = Math.max(1, Math.ceil(total / this.pageSize))
    this.page = Math.min(Math.max(1, this.page), pages)
    const start = (this.page - 1) * this.pageSize
    const pageRows = processed.slice(start, start + this.pageSize)

    mount(this.root, html`
      <div class="table-responsive">
        <table class="table sp-table">
          ${caption ? html`<caption class="visually-hidden">${caption}</caption>` : ''}
          <thead><tr>${columns.map((c) => this.#headerCell(c))}</tr></thead>
          <tbody>${this.#body(pageRows, columns)}</tbody>
        </table>
      </div>
      ${this.status === 'ready' && total > 0 ? this.#footer(total, start, pageRows.length, pages) : ''}`)

    this.options.onChange?.(this.state)
  }

  #headerCell(col) {
    const cls = [col.className, col.hideBelow && HIDE_CLASS[col.hideBelow]].filter(Boolean).join(' ')
    const label = col.srOnlyLabel ? html`<span class="visually-hidden">${col.label}</span>` : col.label
    if (!col.sortable) return html`<th scope="col" class="${cls}">${label}</th>`
    const active = this.sort?.key === col.key
    const ariaSort = active ? (this.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'
    const icon = active ? (this.sort.dir === 'asc' ? 'sort-up' : 'sort-down') : 'chevron-expand'
    return html`<th scope="col" class="${cls}" aria-sort="${ariaSort}">
      <button type="button" class="sort-btn" data-sort="${col.key}">${label}<i class="bi bi-${icon}"></i></button>
    </th>`
  }

  #body(rows, columns) {
    if (this.status === 'loading') return skeletonRows(Math.min(this.pageSize, 8), columns.length)
    if (this.status === 'error') return html`<tr><td colspan="${columns.length}">${errorState(this.error)}</td></tr>`
    if (!rows.length) {
      const empty = this.query || this.rows.length
        ? { icon: 'search', title: 'No matching results', message: 'Try a different search term or clear the filters.' }
        : this.options.empty ?? { title: 'No records yet' }
      return html`<tr><td colspan="${columns.length}">${emptyState(empty)}</td></tr>`
    }
    const clickable = Boolean(this.options.onRowClick)
    return rows.map((row) => html`
      <tr data-key="${row[this.options.rowKey]}" class="${clickable ? 'is-clickable' : ''}">
        ${columns.map((c) => {
          const cls = [c.className, c.hideBelow && HIDE_CLASS[c.hideBelow]].filter(Boolean).join(' ')
          return html`<td class="${cls}">${c.render ? c.render(row) : row[c.key]}</td>`
        })}
      </tr>`)
  }

  #footer(total, start, count, pages) {
    return html`
      <div class="table-footer">
        <div class="d-flex align-items-center gap-2 text-muted">
          <span>Showing <strong>${number(start + 1)}–${number(start + count)}</strong> of <strong>${number(total)}</strong></span>
          <label class="d-flex align-items-center gap-2 ms-2">
            <span class="d-none d-sm-inline">Rows</span>
            <select class="form-select form-select-sm page-size-select" data-page-size aria-label="Rows per page">
              ${this.options.pageSizes.map((s) => html`<option value="${s}" ${s === this.pageSize ? 'selected' : ''}>${s}</option>`)}
            </select>
          </label>
        </div>
        <nav aria-label="Table pagination">
          <ul class="pagination pagination-sm pagination-primary">
            ${this.#pageItem(this.page - 1, html`<i class="bi bi-chevron-left"></i>`, { disabled: this.page === 1, label: 'Previous page' })}
            ${this.#pageWindow(pages).map((p) => (p === '…'
              ? html`<li class="page-item disabled"><span class="page-link">…</span></li>`
              : this.#pageItem(p, p, { active: p === this.page, label: `Page ${p}` })))}
            ${this.#pageItem(this.page + 1, html`<i class="bi bi-chevron-right"></i>`, { disabled: this.page === pages, label: 'Next page' })}
          </ul>
        </nav>
      </div>`
  }

  #pageItem(page, content, { active = false, disabled = false, label = '' } = {}) {
    return html`<li class="page-item ${active ? 'active' : ''} ${disabled ? 'disabled' : ''}">
      <button type="button" class="page-link" data-page="${page}" aria-label="${label}" ${active ? 'aria-current="page"' : ''} ${disabled ? 'disabled' : ''}>${content}</button>
    </li>`
  }

  /** e.g. [1, '…', 4, 5, 6, '…', 20] */
  #pageWindow(pages) {
    if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
    const set = new Set([1, pages, this.page - 1, this.page, this.page + 1])
    const list = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b)
    return list.flatMap((p, i) => (i > 0 && p - list[i - 1] > 1 ? ['…', p] : [p]))
  }

  // ---------------- events (delegated, bound once) ----------------

  #bindEvents() {
    delegate(this.root, 'click', '[data-sort]', (e, btn) => {
      const key = btn.dataset.sort
      const dir = this.sort?.key === key && this.sort.dir === 'asc' ? 'desc' : 'asc'
      this.sort = { key, dir }
      this.render()
      this.root.querySelector(`[data-sort="${key}"]`)?.focus()
    })
    delegate(this.root, 'click', '[data-page]', (e, btn) => {
      if (btn.disabled) return
      this.page = Number(btn.dataset.page)
      this.render()
      this.root.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    this.root.addEventListener('change', (e) => {
      if (!e.target.matches('[data-page-size]')) return
      this.pageSize = Number(e.target.value)
      this.page = 1
      this.render()
    })
    if (this.options.onRowClick) {
      delegate(this.root, 'click', 'tbody tr[data-key]', (e, tr) => {
        if (e.target.closest('a, button, input, .dropdown')) return
        const row = this.rows.find((r) => String(r[this.options.rowKey]) === tr.dataset.key)
        if (row) this.options.onRowClick(row, e)
      })
    }
  }
}
