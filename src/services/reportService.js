import { APP_NAME, paymentLabel, SELF_ID } from '../constants'
import { outstandingOnExpense } from '../utils/calculations/split'
import { formatINR } from '../utils/currency'
import { formatDisplayDate } from '../utils/date'
import { formatSerial } from '../utils/id'

/**
 * Report "documents" are format-neutral descriptions of a report. The export service
 * renders the same document to Excel and PDF, so both always contain identical numbers.
 */

const money = (header, key = 'amount') => ({ header, key, type: 'money' })
const text = (header, key, width) => ({ header, key, type: 'text', width })
const int = (header, key) => ({ header, key, type: 'int' })
const pct = (header, key = 'pct') => ({ header, key, type: 'pct' })

export function transactionRows(expenses, ctx) {
  return expenses.map((e) => {
    const cat = ctx.categoriesById.get(e.categoryId)
    const sub = cat?.subcategories?.find((s) => s.id === e.subcategoryId)
    const others = (e.shares || []).filter((s) => s.personId !== SELF_ID)
    return {
      serial: formatSerial(e.serialNo),
      date: formatDisplayDate(e.date, 'dd MMM yyyy'),
      description: e.description,
      category: cat?.name ?? 'Uncategorised',
      subcategory: sub?.name ?? '',
      people: e.people.map((id) => ctx.peopleById.get(id)?.name ?? 'Unknown').join(', '),
      payment: paymentLabel(e.paymentMethod),
      split: e.splitStatus === 'split' ? 'Split' : 'Not split',
      settlement: e.settlementStatus === 'settled' ? 'Settled' : 'Not settled',
      shares: others.map((s) => `${ctx.peopleById.get(s.personId)?.name ?? 'Unknown'}: ${formatINR(s.amountPaise)}${s.settled ? ' ✓' : ''}`).join('; '),
      owed: outstandingOnExpense(e),
      amount: e.amountPaise,
      notes: e.notes || '',
    }
  })
}

const TX_COLUMNS = [text('No.', 'serial', 9), text('Date', 'date', 13), text('Description', 'description', 30), text('Category', 'category', 14), text('Subcategory', 'subcategory', 14), text('People', 'people', 20), text('Payment', 'payment', 13), text('Split', 'split', 10), text('Settlement', 'settlement', 12), money('Pending from others', 'owed'), money('Amount')]
const TX_PDF_COLUMNS = ['serial', 'date', 'description', 'category', 'people', 'payment', 'settlement', 'amount']

const breakdown = (title, rows, label = 'Name') => ({
  title,
  columns: [text(label, 'name', 26), int('Transactions', 'count'), money('Amount', 'total'), pct('Share')],
  rows,
})

function periodSummary(report) {
  const s = [
    { label: 'Total spent', value: formatINR(report.total), raw: report.total, type: 'money' },
    { label: 'Transactions', value: String(report.count), raw: report.count, type: 'int' },
    { label: 'Average transaction', value: formatINR(report.avgTransaction), raw: report.avgTransaction, type: 'money' },
    { label: `Average per day (${report.calendarDays} calendar days)`, value: formatINR(report.avgPerCalendarDay), raw: report.avgPerCalendarDay, type: 'money' },
  ]
  if (report.elapsedDays && report.elapsedDays !== report.calendarDays) s.push({ label: `Average per day so far (${report.elapsedDays} elapsed days)`, value: formatINR(report.avgPerElapsedDay), raw: report.avgPerElapsedDay, type: 'money' })
  s.push(
    { label: 'Highest spending category', value: report.topCategory ? `${report.topCategory.name} (${formatINR(report.topCategory.total)})` : '—' },
    { label: 'Highest spending day', value: report.highest ? `${formatDisplayDate(report.highest.date)} (${formatINR(report.highest.total)})` : '—' },
    { label: 'Lowest spending day (with spending)', value: report.lowest ? `${formatDisplayDate(report.lowest.date)} (${formatINR(report.lowest.total)})` : '—' },
    { label: 'Pending from others (splits)', value: formatINR(report.outstanding), raw: report.outstanding, type: 'money' },
  )
  return s
}

function baseTables(report, ctx) {
  return [
    breakdown('Category-wise spending', report.categories, 'Category'),
    ...(report.subcategories.length ? [breakdown('Subcategory-wise spending', report.subcategories.map((s) => ({ ...s, name: `${s.categoryName} › ${s.name}`, pct: report.total ? (s.total / report.total) * 100 : 0 })), 'Subcategory')] : []),
    { title: 'Person-wise spending (full amount of shared expenses)', columns: [text('Person', 'name', 22), int('Transactions', 'count'), money('Spent with them', 'total'), money('Their share', 'share'), money('Still owes you', 'owes')], rows: report.people },
    breakdown('Payment-method-wise spending', report.payments, 'Payment method'),
    { title: 'Transactions', columns: TX_COLUMNS, pdfColumns: TX_PDF_COLUMNS, rows: transactionRows(report.transactions, ctx), isTransactions: true },
  ]
}

const comparisonRow = (label, c) => ({ label, value: c && c.pct !== null ? `${c.diff >= 0 ? '+' : '−'}${formatINR(Math.abs(c.diff))} (${c.pct >= 0 ? '+' : ''}${c.pct.toFixed(1)}%)` : 'No data to compare' })

export function dailyDocument(report, ctx, dateISO) {
  return {
    title: `Daily report — ${formatDisplayDate(dateISO, 'EEEE, dd MMM yyyy')}`,
    filename: `${APP_NAME}-daily-${dateISO}`,
    summary: periodSummary(report).filter((s) => !s.label.startsWith('Average per day') && !s.label.includes('day (')),
    tables: baseTables(report, ctx),
  }
}

export function weeklyDocument(data, ctx) {
  const r = data.report
  return {
    title: `Weekly report — ${data.selected.label}: ${formatDisplayDate(data.selected.start)} – ${formatDisplayDate(data.selected.end)}`,
    subtitle: data.selected.isPartial ? `Partial week (${data.selected.days} days within the month)` : 'Full week, Monday to Sunday',
    filename: `${APP_NAME}-weekly-${data.selected.start}`,
    summary: [...periodSummary(r), comparisonRow(`vs previous week (${formatDisplayDate(data.previous.start, 'dd MMM')} – ${formatDisplayDate(data.previous.end, 'dd MMM')})`, data.comparison)],
    tables: [{ title: 'Daily totals', columns: [text('Date', 'date', 18), int('Transactions', 'count'), money('Amount', 'total')], rows: r.series.map((d) => ({ ...d, date: formatDisplayDate(d.date, 'EEE, dd MMM yyyy') })) }, ...baseTables(r, ctx)],
  }
}

export function monthlyDocument(data, ctx) {
  const r = data.report
  return {
    title: `Monthly report — ${data.month}`,
    subtitle: data.isCurrent ? 'Month in progress — figures cover days up to today' : undefined,
    filename: `${APP_NAME}-monthly-${r.range.start.slice(0, 7)}`,
    summary: [...periodSummary(r), comparisonRow(`vs ${data.previousLabel} (full month)`, data.comparison), ...(data.toDate ? [comparisonRow('vs same days last month', data.toDate)] : [])],
    tables: [{ title: 'Week-by-week (Mon–Sun calendar weeks)', columns: [text('Week', 'label', 10), text('Dates', 'rangeLabel', 20), int('Days', 'days'), int('Transactions', 'count'), money('Amount', 'total')], rows: data.weeks }, ...baseTables(r, ctx)],
  }
}

export function yearlyDocument(data, ctx) {
  const r = data.report
  return {
    title: `Yearly report — ${data.year}`,
    subtitle: data.isCurrent ? 'Year in progress — figures cover days up to today' : undefined,
    filename: `${APP_NAME}-yearly-${data.year}`,
    summary: [
      ...periodSummary(r).filter((s) => !s.label.startsWith('Average per day (')),
      { label: `Average per month (${data.elapsedMonthCount} months)`, value: formatINR(data.avgMonthly), raw: data.avgMonthly, type: 'money' },
      { label: 'Most expensive month', value: data.mostExpensiveMonth ? `${data.mostExpensiveMonth.fullLabel} (${formatINR(data.mostExpensiveMonth.total)})` : '—' },
      { label: 'Least expensive month', value: data.leastExpensiveMonth ? `${data.leastExpensiveMonth.fullLabel} (${formatINR(data.leastExpensiveMonth.total)})` : '—' },
      comparisonRow(`vs ${data.year - 1} (full year)`, data.yoy),
      ...(data.yoyToDate ? [comparisonRow(`vs same point in ${data.year - 1}`, data.yoyToDate)] : []),
    ],
    tables: [
      { title: 'Month-by-month', columns: [text('Month', 'fullLabel', 14), int('Transactions', 'count'), money('Amount', 'total')], rows: data.months },
      { title: 'Week-by-week', columns: [text('Week', 'label', 8), text('Dates', 'rangeLabel', 20), int('Transactions', 'count'), money('Amount', 'total')], rows: data.weeks.filter((w) => w.elapsed) },
      ...baseTables(r, ctx),
    ],
  }
}

export function transactionsDocument(expenses, ctx, { title = 'Transactions', subtitle, filename = `${APP_NAME}-transactions` } = {}) {
  const total = expenses.reduce((a, e) => a + e.amountPaise, 0)
  return {
    title,
    subtitle,
    filename,
    summary: [
      { label: 'Transactions', value: String(expenses.length), raw: expenses.length, type: 'int' },
      { label: 'Total amount', value: formatINR(total), raw: total, type: 'money' },
      { label: 'Pending from others', value: formatINR(expenses.reduce((a, e) => a + outstandingOnExpense(e), 0)) },
    ],
    tables: [{ title: 'Transactions', columns: TX_COLUMNS, pdfColumns: TX_PDF_COLUMNS, rows: transactionRows(expenses, ctx), isTransactions: true }],
  }
}

export function debtsDocument(debts, ctx) {
  return {
    title: 'Debts',
    filename: `${APP_NAME}-debts`,
    summary: [],
    tables: [
      {
        title: 'Debts',
        columns: [text('Date', 'date', 13), text('Person', 'person', 18), text('Direction', 'direction', 14), text('Reason', 'description', 30), text('Due', 'due', 13), text('Status', 'status', 12), money('Amount')],
        rows: debts.map((d) => ({ date: formatDisplayDate(d.date), person: ctx.peopleById.get(d.personId)?.name ?? 'Unknown', direction: d.direction === 'i_owe' ? 'You owe' : 'Owes you', description: d.description, due: d.dueDate ? formatDisplayDate(d.dueDate) : '', status: d.status === 'cleared' ? 'Cleared' : 'Not cleared', amount: d.amountPaise })),
      },
    ],
  }
}
