/**
 * Export rows to a CSV file and trigger a download (RFC 4180 quoting).
 * @param {string} filename
 * @param {Array<{ label: string, value: (row: any) => any }>} columns
 * @param {any[]} rows
 */
export function downloadCsv(filename, columns, rows) {
  const quote = (v) => {
    const s = String(v ?? '')
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [
    columns.map((c) => quote(c.label)).join(','),
    ...rows.map((row) => columns.map((c) => quote(c.value(row))).join(','))
  ]
  // BOM so Excel opens UTF-8 (₹, names) correctly
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
