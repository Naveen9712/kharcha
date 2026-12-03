import { APP_NAME } from '../constants'

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function downloadJSON(data, filename) {
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename)
}

const stamp = () => new Date().toISOString().slice(0, 10)
// Indian digit grouping in Excel (lakh/crore).
const INR_FMT = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"#,##0.00'

/** Render a report document to .xlsx (ExcelJS loaded on demand). */
export async function exportExcel(doc) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = APP_NAME
  wb.created = new Date()

  const summary = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] })
  summary.columns = [{ width: 46 }, { width: 22 }, { width: 18 }, { width: 18 }, { width: 18 }]
  summary.addRow([doc.title]).font = { bold: true, size: 15 }
  if (doc.subtitle) summary.addRow([doc.subtitle]).font = { italic: true, color: { argb: 'FF6B7280' } }
  summary.addRow([`Generated ${new Date().toLocaleString('en-IN')}`]).font = { size: 9, color: { argb: 'FF6B7280' } }
  summary.addRow([])
  for (const s of doc.summary) {
    const row = summary.addRow([s.label, s.type === 'money' ? s.raw / 100 : s.type === 'int' ? s.raw : s.value])
    row.getCell(1).font = { color: { argb: 'FF374151' } }
    row.getCell(2).font = { bold: true }
    if (s.type === 'money') row.getCell(2).numFmt = INR_FMT
  }

  for (const t of doc.tables) {
    const ws = t.isTransactions ? wb.addWorksheet('Transactions') : summary
    if (!t.isTransactions) {
      summary.addRow([])
      summary.addRow([t.title]).font = { bold: true, size: 12, color: { argb: 'FF0F766E' } }
    }
    const header = ws.addRow(t.columns.map((c) => c.header))
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }
      cell.alignment = { vertical: 'middle' }
    })
    if (t.isTransactions) {
      ws.columns = t.columns.map((c) => ({ width: c.width || (c.type === 'money' ? 16 : 14) }))
      ws.views = [{ state: 'frozen', ySplit: 1 }]
    }
    for (const r of t.rows) {
      const row = ws.addRow(t.columns.map((c) => (c.type === 'money' ? (r[c.key] ?? 0) / 100 : c.type === 'pct' ? (r[c.key] ?? 0) / 100 : r[c.key] ?? '')))
      t.columns.forEach((c, i) => {
        if (c.type === 'money') row.getCell(i + 1).numFmt = INR_FMT
        if (c.type === 'pct') row.getCell(i + 1).numFmt = '0.0%'
      })
    }
    if (t.columns.some((c) => c.type === 'money') && t.rows.length) {
      const totals = ws.addRow(t.columns.map((c, i) => (i === 0 ? 'Total' : c.type === 'money' && !['owes', 'share', 'owed'].includes(c.key) ? t.rows.reduce((a, r) => a + (r[c.key] ?? 0), 0) / 100 : '')))
      totals.font = { bold: true }
      t.columns.forEach((c, i) => c.type === 'money' && (totals.getCell(i + 1).numFmt = INR_FMT))
      if (t.title.startsWith('Person')) totals.getCell(3).value = '' // person totals overlap — not additive
    }
    if (t.isTransactions && t.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.columns.length } }
  }

  const buf = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${doc.filename}-${stamp()}.xlsx`)
}

/** PDF fonts lack the ₹ glyph, so amounts render as "Rs." in PDFs. */
const pdfMoney = (paise) => `Rs. ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((paise || 0) / 100)}`
const pdfText = (s) => String(s ?? '').replace(/₹/g, 'Rs. ').replace(/[–—]/g, '-').replace(/[›]/g, '>').replace(/[✓]/g, '(paid)').replace(/[−]/g, '-')

/** Render a report document to a printable A4 PDF (jsPDF loaded on demand). */
export async function exportPDF(doc) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = pdf.internal.pageSize.getWidth()
  const M = 40
  const brand = [15, 118, 110]

  pdf.setFillColor(...brand)
  pdf.rect(0, 0, W, 6, 'F')
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(9)
  pdf.setTextColor(...brand)
  pdf.text(APP_NAME.toUpperCase(), M, 30)
  pdf.setTextColor(20, 24, 31)
  pdf.setFontSize(16)
  const titleLines = pdf.splitTextToSize(pdfText(doc.title), W - M * 2)
  pdf.text(titleLines, M, 52)
  let y = 52 + titleLines.length * 18
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(107, 114, 128)
  if (doc.subtitle) {
    pdf.text(pdfText(doc.subtitle), M, y)
    y += 13
  }
  pdf.text(`Generated ${new Date().toLocaleString('en-IN')}`, M, y)
  y += 16

  // Summary "cards" as a 2-column grid
  if (doc.summary.length) {
    const cells = doc.summary.map((s) => [pdfText(s.label), s.type === 'money' ? pdfMoney(s.raw) : pdfText(s.value)])
    const rows = []
    for (let i = 0; i < cells.length; i += 2) rows.push([...cells[i], ...(cells[i + 1] || ['', ''])])
    autoTable(pdf, {
      startY: y,
      body: rows,
      theme: 'plain',
      margin: { left: M, right: M },
      styles: { fontSize: 8.5, cellPadding: { top: 5, bottom: 5, left: 6, right: 6 }, textColor: [55, 65, 81] },
      columnStyles: { 1: { fontStyle: 'bold', textColor: [20, 24, 31] }, 3: { fontStyle: 'bold', textColor: [20, 24, 31] } },
      didParseCell: (d) => {
        d.cell.styles.fillColor = d.row.index % 2 ? [255, 255, 255] : [245, 246, 243]
      },
    })
    y = pdf.lastAutoTable.finalY + 18
  }

  for (const t of doc.tables) {
    if (!t.rows.length) continue
    const cols = t.pdfColumns ? t.columns.filter((c) => t.pdfColumns.includes(c.key)) : t.columns
    if (y > pdf.internal.pageSize.getHeight() - 90) {
      pdf.addPage()
      y = 50
    }
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(11)
    pdf.setTextColor(...brand)
    pdf.text(pdfText(t.title), M, y)
    autoTable(pdf, {
      startY: y + 6,
      head: [cols.map((c) => c.header)],
      body: t.rows.map((r) => cols.map((c) => (c.type === 'money' ? pdfMoney(r[c.key]) : c.type === 'pct' ? `${(r[c.key] ?? 0).toFixed(1)}%` : pdfText(r[c.key])))),
      margin: { left: M, right: M },
      styles: { fontSize: t.isTransactions ? 7.5 : 8.5, cellPadding: 4, overflow: 'linebreak', textColor: [31, 41, 55] },
      headStyles: { fillColor: brand, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: Object.fromEntries(cols.map((c, i) => [i, c.type === 'money' || c.type === 'int' || c.type === 'pct' ? { halign: 'right' } : {}])),
    })
    y = pdf.lastAutoTable.finalY + 22
  }

  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    pdf.setPage(i)
    pdf.setFontSize(8)
    pdf.setTextColor(150)
    pdf.text(`Page ${i} of ${pages}`, W - M, pdf.internal.pageSize.getHeight() - 20, { align: 'right' })
  }
  pdf.save(`${doc.filename}-${stamp()}.pdf`)
}
