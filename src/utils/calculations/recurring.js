import { addDays, addMonths, addWeeks, addYears, fromISODate, toISODate } from '../date'

/**
 * Date of the n-th occurrence (0-based), always computed from the start date so
 * month-end dates don't drift (31 Jan → 28/29 Feb → 31 Mar).
 */
export function occurrenceDate(startISO, frequency, n) {
  const s = fromISODate(startISO)
  const d =
    frequency === 'daily' ? addDays(s, n) : frequency === 'weekly' ? addWeeks(s, n) : frequency === 'monthly' ? addMonths(s, n) : addYears(s, n)
  return toISODate(d)
}

/** Occurrence indexes/dates due up to and including today, never in the future. */
export function dueOccurrences(template, today, limit = 1000) {
  const out = []
  let n = template.nextIndex ?? 0
  while (out.length < limit) {
    const date = occurrenceDate(template.startDate, template.frequency, n)
    if (date > today) break
    if (template.endDate && date > template.endDate) break
    out.push({ index: n, date })
    n += 1
  }
  return out
}

export function nextOccurrence(template) {
  const n = template.nextIndex ?? 0
  const date = occurrenceDate(template.startDate, template.frequency, n)
  if (template.endDate && date > template.endDate) return null
  return date
}
