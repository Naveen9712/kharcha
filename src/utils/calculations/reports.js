import {
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  format,
  fromISODate,
  monthRange,
  parseISO,
  previousPeriodToDate,
  startOfMonth,
  startOfWeek,
  subDays,
  toISODate,
  WEEK_OPTS,
  weekRange,
  weeksOfMonth,
  weeksOfYear,
  yearRange,
  dayRange,
} from '../date'
import { percentChange } from '../currency'
import {
  byCategory,
  byPaymentMethod,
  byPerson,
  bySubcategory,
  dailySeries,
  dayExtremes,
  filterByRange,
  mostFrequentCategory,
  periodStats,
  sumAmounts,
  totalOutstanding,
} from './aggregate'

const compare = (current, previous) => ({
  current,
  previous,
  diff: current - previous,
  pct: percentChange(current, previous),
})

/** Everything a report needs for one date range. */
export function buildPeriodReport(expenses, ctx, r, today) {
  const stats = periodStats(expenses, r, today)
  const seriesRange = { start: r.start, end: r.end > today ? (r.start > today ? r.start : today) : r.end }
  const series = r.start > today ? [] : dailySeries(stats.items, seriesRange)
  const extremes = dayExtremes(series)
  const categories = byCategory(stats.items, ctx.categoriesById)
  return {
    range: r,
    ...stats,
    series,
    ...extremes,
    categories,
    subcategories: bySubcategory(stats.items, ctx.categoriesById),
    people: byPerson(stats.items, ctx.peopleById),
    payments: byPaymentMethod(stats.items),
    topCategory: categories[0] ?? null,
    frequentCategory: mostFrequentCategory(stats.items, ctx.categoriesById),
    outstanding: totalOutstanding(stats.items),
    transactions: [...stats.items].sort((a, b) => (a.date === b.date ? (b.serialNo ?? 0) - (a.serialNo ?? 0) : a.date < b.date ? 1 : -1)),
  }
}

/** Weekly report: real Mon–Sun weeks of a month (partial weeks kept), previous week = preceding segment. */
export function buildWeeklyReport(expenses, ctx, monthDate, weekIndex, today) {
  const weeks = weeksOfMonth(monthDate).map((w) => ({
    ...w,
    total: sumAmounts(filterByRange(expenses, w)),
    count: filterByRange(expenses, w).length,
    isFuture: w.start > today,
  }))
  const selected = weeks.find((w) => w.index === weekIndex) ?? weeks[0]
  const report = buildPeriodReport(expenses, ctx, selected, today)

  // Previous week, like-for-like: the same weekdays one week earlier (partial weeks and
  // in-progress weeks compare the same number of days, never a 6-day week vs a 1-day stub).
  const endISO = selected.end > today ? today : selected.end
  const prevSeg = selected.start > today ? { start: toISODate(addWeeks(fromISODate(selected.start), -1)), end: toISODate(addWeeks(fromISODate(selected.start), -1)) } : { start: toISODate(addWeeks(fromISODate(selected.start), -1)), end: toISODate(addWeeks(fromISODate(endISO), -1)) }
  const prevTotal = sumAmounts(filterByRange(expenses, prevSeg))
  return {
    weeks,
    selected,
    report,
    previous: { ...prevSeg, total: prevTotal },
    comparison: compare(report.total, prevTotal),
  }
}

export function buildMonthlyReport(expenses, ctx, monthDate, today) {
  const r = monthRange(monthDate)
  const report = buildPeriodReport(expenses, ctx, r, today)
  const weeks = weeksOfMonth(monthDate).map((w) => {
    const items = filterByRange(expenses, w)
    return { ...w, total: sumAmounts(items), count: items.length }
  })
  const prevMonth = addMonths(monthDate, -1)
  const prevRange = monthRange(prevMonth)
  const prevItems = filterByRange(expenses, prevRange)
  const isCurrent = r.start <= today && r.end >= today
  // For a month in progress, compare categories against the same days of last month (like-for-like).
  const prevCatItems = isCurrent ? filterByRange(expenses, previousPeriodToDate('month', fromISODate(today)).previous) : prevItems
  const prevCats = new Map(byCategory(prevCatItems, ctx.categoriesById).map((c) => [c.id, c.total]))
  const isFuture = r.start > today

  let toDate = null
  if (isCurrent) {
    const p = previousPeriodToDate('month', fromISODate(today))
    toDate = { ...compare(sumAmounts(filterByRange(expenses, p.current)), sumAmounts(filterByRange(expenses, p.previous))), previousRange: p.previous }
  }

  return {
    month: format(monthDate, 'MMMM yyyy'),
    isCurrent,
    isFuture,
    report,
    weeks,
    previousLabel: format(prevMonth, 'MMMM yyyy'),
    comparison: compare(report.total, sumAmounts(prevItems)),
    toDate,
    categoryChangeBasis: isCurrent ? 'same-days' : 'full-month',
    categoryChanges: report.categories.map((c) => ({ ...c, previous: prevCats.get(c.id) ?? 0, change: percentChange(c.total, prevCats.get(c.id) ?? 0) })),
  }
}

export function buildYearlyReport(expenses, ctx, yearDate, today) {
  const r = yearRange(yearDate)
  const report = buildPeriodReport(expenses, ctx, r, today)
  const year = yearDate.getFullYear()
  const months = Array.from({ length: 12 }, (_, m) => {
    const md = new Date(year, m, 1)
    const mr = monthRange(md)
    const items = filterByRange(report.items, mr)
    return { index: m, key: format(md, 'yyyy-MM'), label: format(md, 'MMM'), fullLabel: format(md, 'MMMM'), start: mr.start, end: mr.end, total: sumAmounts(items), count: items.length, elapsed: mr.start <= today }
  })
  const elapsedMonths = months.filter((m) => m.elapsed)
  const weeks = weeksOfYear(yearDate).map((w) => {
    const items = filterByRange(report.items, w)
    return { ...w, total: sumAmounts(items), count: items.length, elapsed: w.start <= today }
  })
  const most = elapsedMonths.length ? elapsedMonths.reduce((a, b) => (b.total > a.total ? b : a)) : null
  const least = elapsedMonths.length ? elapsedMonths.reduce((a, b) => (b.total < a.total ? b : a)) : null

  const prevItems = filterByRange(expenses, yearRange(addYears(yearDate, -1)))
  const prevTotal = sumAmounts(prevItems)
  const isCurrent = r.start <= today && r.end >= today
  let yoyToDate = null
  if (isCurrent && prevItems.length) {
    const p = previousPeriodToDate('year', fromISODate(today))
    yoyToDate = compare(sumAmounts(filterByRange(expenses, p.current)), sumAmounts(filterByRange(expenses, p.previous)))
  }

  return {
    year,
    isCurrent,
    report,
    months,
    weeks,
    elapsedMonthCount: elapsedMonths.length,
    avgMonthly: elapsedMonths.length ? Math.round(report.total / elapsedMonths.length) : 0,
    mostExpensiveMonth: most && most.total > 0 ? most : null,
    leastExpensiveMonth: least && report.count ? least : null,
    hasPreviousYear: prevItems.length > 0,
    yoy: prevItems.length ? compare(report.total, prevTotal) : null,
    yoyToDate,
  }
}

/** Dashboard headline numbers with like-for-like "to-date" comparisons. */
export function buildDashboardSummary(expenses, today) {
  const t = fromISODate(today)
  const kinds = ['day', 'week', 'month', 'year']
  const out = {}
  for (const k of kinds) {
    const p = previousPeriodToDate(k, t)
    out[k] = { ...compare(sumAmounts(filterByRange(expenses, p.current)), sumAmounts(filterByRange(expenses, p.previous))), range: p.current, previousRange: p.previous }
  }
  const month = periodStats(expenses, monthRange(t), today)
  const prevMonthTo = previousPeriodToDate('month', t)
  const prevMonthAvg = (() => {
    const s = periodStats(expenses, prevMonthTo.previous, today)
    return s.elapsedDays ? Math.round(s.total / s.elapsedDays) : 0
  })()
  return {
    today: out.day,
    week: out.week,
    month: out.month,
    year: out.year,
    totalTransactions: expenses.length,
    avgDaily: { ...compare(month.avgPerElapsedDay, prevMonthAvg), elapsedDays: month.elapsedDays },
  }
}

/** Trend series for the dashboard switcher. */
export function buildTrend(expenses, view, today) {
  const t = fromISODate(today)
  if (view === 'daily') {
    const r = { start: toISODate(subDays(t, 29)), end: today }
    return dailySeries(expenses, r).map((d) => ({ key: d.date, label: format(parseISO(d.date), 'dd MMM'), total: d.total, count: d.count }))
  }
  if (view === 'weekly') {
    const thisWeek = startOfWeek(t, WEEK_OPTS)
    return Array.from({ length: 12 }, (_, i) => {
      const ws = addWeeks(thisWeek, i - 11)
      const wr = weekRange(ws)
      const items = filterByRange(expenses, wr)
      return { key: wr.start, label: format(ws, 'dd MMM'), total: sumAmounts(items), count: items.length }
    })
  }
  if (view === 'monthly') {
    const thisMonth = startOfMonth(t)
    return Array.from({ length: 12 }, (_, i) => {
      const ms = addMonths(thisMonth, i - 11)
      const items = filterByRange(expenses, monthRange(ms))
      return { key: format(ms, 'yyyy-MM'), label: format(ms, 'MMM yy'), total: sumAmounts(items), count: items.length }
    })
  }
  // yearly: every year that has data, plus the current year
  const years = new Set(expenses.map((e) => Number(e.date.slice(0, 4))))
  years.add(t.getFullYear())
  return [...years]
    .sort((a, b) => a - b)
    .map((y) => {
      const items = filterByRange(expenses, yearRange(new Date(y, 0, 1)))
      return { key: String(y), label: String(y), total: sumAmounts(items), count: items.length }
    })
}

/** 12-month comparison for a given year (used on the dashboard). */
export function monthlyComparison(expenses, year, today) {
  return Array.from({ length: 12 }, (_, m) => {
    const md = new Date(year, m, 1)
    const items = filterByRange(expenses, monthRange(md))
    return { key: format(md, 'yyyy-MM'), label: format(md, 'MMM'), total: sumAmounts(items), count: items.length, future: toISODate(md) > today }
  })
}

export function buildDailyReport(expenses, ctx, dateISO, today) {
  return buildPeriodReport(expenses, ctx, dayRange(fromISODate(dateISO)), today)
}

export { endOfMonth }
