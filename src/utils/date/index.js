import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  getDaysInMonth,
  isValid,
  max as maxDate,
  min as minDate,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
} from 'date-fns'

// Dates are stored as local calendar strings 'yyyy-MM-dd'. No time zone shifting.
export const ISO = 'yyyy-MM-dd'
export const WEEK_OPTS = { weekStartsOn: 1 } // Monday

export const toISODate = (date) => format(date, ISO)
export const fromISODate = (str) => parseISO(str)
export const todayISO = (now = new Date()) => format(now, ISO)

export function isValidISODate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && isValid(parseISO(str)) && format(parseISO(str), ISO) === str
}

export const isFutureISO = (str, today = todayISO()) => str > today

export const formatDisplayDate = (str, pattern = 'dd MMM yyyy') => (str ? format(parseISO(str), pattern) : '—')
export const formatMonthLabel = (date) => format(date, 'MMMM yyyy')

/** A closed date range of ISO strings. */
export const range = (start, end) => ({ start: toISODate(start), end: toISODate(end) })

export const dayRange = (date) => range(date, date)
export const weekRange = (date) => range(startOfWeek(date, WEEK_OPTS), endOfWeek(date, WEEK_OPTS))
export const monthRange = (date) => range(startOfMonth(date), endOfMonth(date))
export const yearRange = (date) => range(startOfYear(date), endOfYear(date))

export const inRange = (iso, r) => iso >= r.start && iso <= r.end

export const daysInRange = (r) => differenceInCalendarDays(parseISO(r.end), parseISO(r.start)) + 1

/** Clip a range so it never extends past `today` — future days are not "elapsed". Returns null if entirely in the future. */
export function clipToToday(r, today = todayISO()) {
  if (r.start > today) return null
  return { start: r.start, end: r.end > today ? today : r.end }
}

/**
 * Real calendar weeks (Mon–Sun) overlapping a month, clipped to the month.
 * Partial weeks at the start/end of the month are kept as-is (never 4 equal chunks).
 */
export function weeksOfMonth(monthDate) {
  const mStart = startOfMonth(monthDate)
  const mEnd = endOfMonth(monthDate)
  const weeks = []
  let cursor = startOfWeek(mStart, WEEK_OPTS)
  let index = 1
  while (cursor <= mEnd) {
    const wEnd = endOfWeek(cursor, WEEK_OPTS)
    const start = maxDate([cursor, mStart])
    const end = minDate([wEnd, mEnd])
    const days = differenceInCalendarDays(end, start) + 1
    weeks.push({
      index,
      start: toISODate(start),
      end: toISODate(end),
      days,
      isPartial: days < 7,
      label: `Week ${index}`,
      rangeLabel: `${format(start, 'dd MMM')} – ${format(end, 'dd MMM')}`,
    })
    cursor = addWeeks(cursor, 1)
    index += 1
  }
  return weeks
}

/** Full Mon–Sun weeks overlapping a year, clipped to the year (week 1 may start on Jan 1). */
export function weeksOfYear(yearDate) {
  const yStart = startOfYear(yearDate)
  const yEnd = endOfYear(yearDate)
  const weeks = []
  let cursor = startOfWeek(yStart, WEEK_OPTS)
  let index = 1
  while (cursor <= yEnd) {
    const start = maxDate([cursor, yStart])
    const end = minDate([endOfWeek(cursor, WEEK_OPTS), yEnd])
    weeks.push({ index, start: toISODate(start), end: toISODate(end), label: `W${index}`, rangeLabel: `${format(start, 'dd MMM')} – ${format(end, 'dd MMM')}` })
    cursor = addWeeks(cursor, 1)
    index += 1
  }
  return weeks
}

export const eachDay = (r) => eachDayOfInterval({ start: parseISO(r.start), end: parseISO(r.end) }).map(toISODate)

export const daysInMonth = (date) => getDaysInMonth(date)

/**
 * "To-date" comparison: the same number of elapsed days at the start of the previous period.
 * e.g. this month 1–12 Dec vs 1–12 Nov (clamped to the previous period's end).
 */
export function previousPeriodToDate(kind, today = new Date()) {
  const t = today
  if (kind === 'day') {
    const y = subDays(t, 1)
    return { current: dayRange(t), previous: dayRange(y) }
  }
  if (kind === 'week') {
    const cs = startOfWeek(t, WEEK_OPTS)
    const elapsed = differenceInCalendarDays(t, cs)
    const ps = addWeeks(cs, -1)
    return { current: range(cs, t), previous: range(ps, addDays(ps, elapsed)) }
  }
  if (kind === 'month') {
    const cs = startOfMonth(t)
    const elapsed = differenceInCalendarDays(t, cs)
    const ps = addMonths(cs, -1)
    const pe = minDate([addDays(ps, elapsed), endOfMonth(ps)])
    return { current: range(cs, t), previous: range(ps, pe) }
  }
  if (kind === 'year') {
    const cs = startOfYear(t)
    const ps = addYears(cs, -1)
    const pe = minDate([addYears(t, -1), endOfYear(ps)])
    return { current: range(cs, t), previous: range(ps, pe) }
  }
  throw new Error(`Unknown period kind: ${kind}`)
}

export { addDays, addMonths, addWeeks, addYears, format, parseISO, startOfMonth, endOfMonth, startOfYear, endOfYear, startOfWeek, endOfWeek, subDays }
