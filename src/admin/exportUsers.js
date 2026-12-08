import { APP_NAME } from '../constants'
import { downloadBlob } from '../services/exportService'
import { ROLE_LABEL, STATE_LABEL } from './format'

const COLUMNS = [
  ['ID', (u) => u.id, 8],
  ['Name', (u) => u.name, 24],
  ['Username', (u) => u.username, 20],
  ['Role', (u) => ROLE_LABEL[u.role] || u.role, 10],
  ['Status', (u) => STATE_LABEL[u.state] || u.state, 11],
  ['Registered', (u) => (u.createdAt ? new Date(u.createdAt) : null), 20, 'date'],
  ['Last active', (u) => (u.lastActiveAt ? new Date(u.lastActiveAt) : null), 20, 'date'],
  ['Last login', (u) => (u.lastLoginAt ? new Date(u.lastLoginAt) : null), 20, 'date'],
  ['Active days (30d)', (u) => u.daysActive30, 16],
  ['Actions (30d)', (u) => u.actions30, 14],
  ['Expenses recorded', (u) => u.expenseCount, 17],
  ['Feedback sent', (u) => u.feedbackCount, 14],
  ['Must change password', (u) => (u.mustChangePassword ? 'Yes' : 'No'), 20],
  ['Disabled reason', (u) => u.disabledReason || '', 26],
]
const stamp = () => new Date().toISOString().slice(0, 10)
const iso = (d) => (d instanceof Date ? d.toISOString().replace('T', ' ').slice(0, 19) : d)

export function usersToCSV(rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(iso(v))
    // Neutralise spreadsheet formulas (CSV injection) and quote when needed.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const lines = [COLUMNS.map((c) => c[0]).join(','), ...rows.map((u) => COLUMNS.map((c) => esc(c[1](u))).join(','))]
  return '﻿' + lines.join('\r\n')
}

export function downloadUsersCSV(rows) {
  downloadBlob(new Blob([usersToCSV(rows)], { type: 'text/csv;charset=utf-8' }), `${APP_NAME.toLowerCase()}-users-${stamp()}.csv`)
}

export async function downloadUsersExcel(rows, { filters = {}, inactiveDays } = {}) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = `${APP_NAME} admin`
  wb.created = new Date()
  const ws = wb.addWorksheet('Users', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = COLUMNS.map(([header, , width, type]) => ({ header, width, style: type === 'date' ? { numFmt: 'dd mmm yyyy hh:mm' } : {} }))
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }
  rows.forEach((u) => ws.addRow(COLUMNS.map((c) => c[1](u))))
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } }

  const info = wb.addWorksheet('Report info')
  info.columns = [{ width: 26 }, { width: 50 }]
  info.addRow([`${APP_NAME} — user report`]).font = { bold: true, size: 14 }
  info.addRow(['Generated', new Date().toLocaleString('en-IN')])
  info.addRow(['Users in report', rows.length])
  info.addRow(['Inactive after', `${inactiveDays} days without activity`])
  for (const [k, v] of Object.entries(filters)) if (v) info.addRow([`Filter: ${k}`, String(v)])
  info.addRow([])
  info.addRow(['Note', 'Contains personal data (names, usernames, activity). Store and share it carefully.']).font = { italic: true }

  const buf = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${APP_NAME.toLowerCase()}-users-${stamp()}.xlsx`)
}
