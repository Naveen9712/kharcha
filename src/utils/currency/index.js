// All money is stored as integer paise. These helpers are the only place that
// converts between user input / display strings and paise.

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})
const compactFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

/** Parse a user-entered rupee string ("1,234.5") into integer paise. Returns NaN when invalid. */
export function rupeesToPaise(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return NaN
    return Math.round(input * 100)
  }
  if (typeof input !== 'string') return NaN
  const cleaned = input.replace(/[₹,\s]/g, '')
  if (!/^\d*(\.\d{0,2})?$/.test(cleaned) || cleaned === '' || cleaned === '.') return NaN
  const [whole, frac = ''] = cleaned.split('.')
  return Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2))
}

/** Convert paise to a plain rupee string suitable for an input field ("1234.50"). */
export function paiseToInput(paise) {
  if (!Number.isFinite(paise)) return ''
  const sign = paise < 0 ? '-' : ''
  const abs = Math.abs(paise)
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${String(frac).padStart(2, '0')}`
}

export const paiseToRupees = (paise) => paise / 100

/** ₹1,23,456.78 — Indian digit grouping. Pass { whole: true } to drop paise when zero-heavy UIs need it. */
export function formatINR(paise, { whole = false } = {}) {
  const value = Number.isFinite(paise) ? paise / 100 : 0
  if (whole) return inrWhole.format(Math.round(value))
  return inrFormatter.format(value)
}

/** Short labels for chart axes: ₹950, ₹12.5K, ₹3.2L, ₹1.1Cr (Indian units). */
export function formatINRCompact(paise) {
  const r = (Number.isFinite(paise) ? paise : 0) / 100
  const abs = Math.abs(r)
  const sign = r < 0 ? '-' : ''
  if (abs >= 1e7) return `${sign}₹${compactFormatter.format(abs / 1e7)}Cr`
  if (abs >= 1e5) return `${sign}₹${compactFormatter.format(abs / 1e5)}L`
  if (abs >= 1e3) return `${sign}₹${compactFormatter.format(abs / 1e3)}K`
  return `${sign}₹${Math.round(abs)}`
}

/** Split a total into n integer parts that sum exactly to the total (remainder paise go to the first parts). */
export function splitEvenly(totalPaise, n) {
  if (!Number.isInteger(totalPaise) || n <= 0) return []
  const base = Math.floor(totalPaise / n)
  const remainder = totalPaise - base * n
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0))
}

export const sumPaise = (values) => values.reduce((acc, v) => acc + (Number.isInteger(v) ? v : 0), 0)

export function percentChange(current, previous) {
  if (!previous) return current ? null : 0 // null = "no baseline"
  return ((current - previous) / previous) * 100
}

export const formatPercent = (value, digits = 1) =>
  value == null || !Number.isFinite(value) ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
