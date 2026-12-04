import { DEBT_DIRECTION, DEBT_STATUS, FREQUENCIES, PAYMENT_METHOD_IDS, SELF_ID, SETTLEMENT_STATUS, SPLIT_STATUS } from '../../constants'
import { isValidISODate, todayISO } from '../date'
import { sumPaise } from '../currency'

const MAX_AMOUNT_PAISE = 10_000_000_00 // ₹10 crore per entry — guards against typos

export function validateAmount(paise, label = 'Amount') {
  if (!Number.isInteger(paise) || Number.isNaN(paise)) return `${label} must be a valid number with up to 2 decimals.`
  if (paise <= 0) return `${label} must be greater than zero.`
  if (paise > MAX_AMOUNT_PAISE) return `${label} looks too large.`
  return null
}

export function validateDate(iso, { allowFuture = false, today = todayISO() } = {}) {
  if (!isValidISODate(iso)) return 'Choose a valid date.'
  if (!allowFuture && iso > today) return 'Future dates are not allowed — record only today or past transactions.'
  if (iso < '1970-01-01') return 'Date is too far in the past.'
  return null
}

/** Validates a fully-resolved expense record (people already have ids). */
export function validateExpense(e, { categories = [], today = todayISO() } = {}) {
  const errors = {}
  const amt = validateAmount(e.amountPaise)
  if (amt) errors.amount = amt
  const dt = validateDate(e.date, { today })
  if (dt) errors.date = dt
  const cat = categories.find((c) => c.id === e.categoryId)
  if (!cat) errors.categoryId = 'Choose a category.'
  else if (e.subcategoryId && !cat.subcategories?.some((s) => s.id === e.subcategoryId)) errors.subcategoryId = 'Subcategory does not belong to this category.'
  if (!e.description || !e.description.trim()) errors.description = 'Describe what this was for.'
  else if (e.description.length > 200) errors.description = 'Keep the description under 200 characters.'
  if (!PAYMENT_METHOD_IDS.includes(e.paymentMethod)) errors.paymentMethod = 'Choose a payment method.'
  if (e.notes && e.notes.length > 1000) errors.notes = 'Notes are limited to 1000 characters.'
  if (![SPLIT_STATUS.SPLIT, SPLIT_STATUS.NOT_SPLIT].includes(e.splitStatus)) errors.splitStatus = 'Invalid split status.'
  if (![SETTLEMENT_STATUS.SETTLED, SETTLEMENT_STATUS.NOT_SETTLED].includes(e.settlementStatus)) errors.settlementStatus = 'Invalid settlement status.'
  if (e.splitStatus === SPLIT_STATUS.SPLIT) {
    const others = (e.shares || []).filter((s) => s.personId !== SELF_ID)
    if (!others.length) errors.shares = 'Add at least one person to split with.'
    else if (sumPaise((e.shares || []).map((s) => s.amountPaise)) !== e.amountPaise) errors.shares = 'Split shares must add up to the total amount.'
    else if (e.shares.some((s) => !Number.isInteger(s.amountPaise) || s.amountPaise < 0)) errors.shares = 'Share amounts must be zero or more.'
  }
  return { valid: Object.keys(errors).length === 0, errors }
}

export function validateDebt(d, { today = todayISO() } = {}) {
  const errors = {}
  if (!d.personId) errors.person = "Enter the person's name."
  const amt = validateAmount(d.amountPaise)
  if (amt) errors.amount = amt
  const dt = validateDate(d.date, { today })
  if (dt) errors.date = dt
  if (!Object.values(DEBT_DIRECTION).includes(d.direction)) errors.direction = 'Choose who owes whom.'
  if (!Object.values(DEBT_STATUS).includes(d.status)) errors.status = 'Invalid status.'
  if (d.description && d.description.length > 300) errors.description = 'Keep the reason under 300 characters.'
  // The due date may be in the future (that's the point of a reminder), but not before the debt date.
  if (d.dueDate) {
    if (!isValidISODate(d.dueDate)) errors.dueDate = 'Choose a valid due date.'
    else if (isValidISODate(d.date) && d.dueDate < d.date) errors.dueDate = 'Due date cannot be before the debt date.'
  }
  return { valid: Object.keys(errors).length === 0, errors }
}

export function validateRecurring(r, { categories = [] } = {}) {
  const errors = {}
  const amt = validateAmount(r.amountPaise)
  if (amt) errors.amount = amt
  if (!isValidISODate(r.startDate)) errors.startDate = 'Choose a valid start date.'
  if (r.endDate && (!isValidISODate(r.endDate) || r.endDate < r.startDate)) errors.endDate = 'End date must be after the start date.'
  if (!FREQUENCIES.some((f) => f.id === r.frequency)) errors.frequency = 'Choose a frequency.'
  if (!categories.some((c) => c.id === r.categoryId)) errors.categoryId = 'Choose a category.'
  if (!r.description?.trim()) errors.description = 'Give this recurring expense a description.'
  if (!PAYMENT_METHOD_IDS.includes(r.paymentMethod)) errors.paymentMethod = 'Choose a payment method.'
  if (r.splitStatus === SPLIT_STATUS.SPLIT && !(r.people || []).length) errors.shares = 'Add at least one person to split with.'
  return { valid: Object.keys(errors).length === 0, errors }
}

export function validateName(name, { label = 'Name', existing = [], currentId = null, max = 60 } = {}) {
  const n = (name || '').trim()
  if (!n) return `${label} is required.`
  if (n.length > max) return `${label} must be under ${max} characters.`
  if (existing.some((x) => x.id !== currentId && x.name.trim().toLowerCase() === n.toLowerCase())) return `${label} "${n}" already exists.`
  return null
}
