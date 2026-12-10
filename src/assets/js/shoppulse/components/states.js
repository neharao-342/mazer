/**
 * Loading / empty / error states. Every data-bound component renders one of
 * these while data is loading or when something goes wrong, so the UI never
 * shows a blank card.
 */
import { html, raw } from '../utils/dom.js'

export const skeletonLines = (lines = 3) =>
  html`<div class="d-flex flex-column gap-2 py-2" aria-hidden="true">${Array.from({ length: lines }, (_, i) =>
    html`<span class="skeleton" style="width:${[92, 76, 84, 64, 88][i % 5]}%;height:.85rem"></span>`)}</div>`

export const skeletonBlock = (height = 280) =>
  html`<span class="skeleton w-100" style="height:${height}px" aria-hidden="true"></span>`

export const skeletonRows = (rows = 6, cols = 5) =>
  html`${Array.from({ length: rows }, () => html`<tr aria-hidden="true">${Array.from({ length: cols }, (_, i) =>
    html`<td><span class="skeleton" style="width:${i === 0 ? 70 : 50 + ((i * 13) % 40)}%"></span></td>`)}</tr>`)}`

export const loadingRegion = (label = 'Loading…') =>
  html`<span class="visually-hidden" role="status">${label}</span>`

export const emptyState = ({ icon = 'inbox', title = 'Nothing here yet', message = '', action = '' } = {}) =>
  html`<div class="state-block">
    <div class="state-icon"><i class="bi bi-${icon}"></i></div>
    <h6>${title}</h6>
    ${message ? html`<p>${message}</p>` : ''}
    ${action ? raw(action) : ''}
  </div>`

/**
 * Error state with a retry button. The page passes a retry handler via
 * `bindRetry` after mounting.
 */
export const errorState = (error, { title = 'Could not load data' } = {}) => {
  const isNetwork = error?.isNetworkError
  const hint = isNetwork
    ? 'The data source is unreachable. If you selected the REST API, make sure `npm run api` is running, or switch to Static JSON in Settings.'
    : error?.message ?? 'Something went wrong.'
  return html`<div class="state-block is-error" role="alert">
    <div class="state-icon"><i class="bi bi-wifi-off"></i></div>
    <h6>${title}</h6>
    <p>${hint}</p>
    <div class="d-flex gap-2 justify-content-center flex-wrap">
      <button type="button" class="btn btn-sm btn-primary" data-action="retry"><i class="bi bi-arrow-clockwise me-1"></i>Try again</button>
      ${isNetwork ? html`<a class="btn btn-sm btn-light" href="settings.html#data-source">Data source settings</a>` : ''}
    </div>
  </div>`
}

export function bindRetry(container, handler) {
  container?.querySelector('[data-action="retry"]')?.addEventListener('click', handler, { once: true })
}
