export const APP_NAME = 'Kharcha'
export const APP_TAGLINE = 'Smart expense tracker'
export const APP_VERSION = '1.5.0'
export const STORAGE_NAMESPACE = 'kharcha'
export const SCHEMA_VERSION = 2

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'debit_card', label: 'Debit Card' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'bank_transfer', label: 'Bank Transfer' },
  { id: 'other', label: 'Other' },
]
export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((p) => p.id)
export const paymentLabel = (id) => PAYMENT_METHODS.find((p) => p.id === id)?.label ?? 'Other'

export const DEFAULT_CATEGORIES = [
  { name: 'Food', color: '#f97316', icon: 'utensils' },
  { name: 'Travel', color: '#0ea5e9', icon: 'plane' },
  { name: 'Shopping', color: '#ec4899', icon: 'shopping-bag' },
  { name: 'Groceries', color: '#22c55e', icon: 'shopping-basket' },
  { name: 'Bills', color: '#eab308', icon: 'receipt' },
  { name: 'Entertainment', color: '#a855f7', icon: 'clapperboard' },
  { name: 'Health', color: '#ef4444', icon: 'heart-pulse' },
  { name: 'Family', color: '#14b8a6', icon: 'home' },
  { name: 'Friends', color: '#6366f1', icon: 'users' },
  { name: 'Education', color: '#0891b2', icon: 'graduation-cap' },
  { name: 'Rent', color: '#78716c', icon: 'building' },
  { name: 'Utilities', color: '#84cc16', icon: 'plug' },
  { name: 'Other', color: '#64748b', icon: 'circle' },
]

// Categories considered "discretionary" when suggesting where spending could be trimmed.
export const DISCRETIONARY_CATEGORY_NAMES = ['Food', 'Shopping', 'Entertainment', 'Travel', 'Friends']

export const CATEGORY_COLOR_SWATCHES = [
  '#f97316', '#0ea5e9', '#ec4899', '#22c55e', '#eab308', '#a855f7', '#ef4444',
  '#14b8a6', '#6366f1', '#0891b2', '#78716c', '#84cc16', '#64748b', '#d946ef',
  '#f43f5e', '#10b981', '#3b82f6', '#f59e0b',
]

export const SPLIT_STATUS = { SPLIT: 'split', NOT_SPLIT: 'not_split' }
export const SETTLEMENT_STATUS = { SETTLED: 'settled', NOT_SETTLED: 'not_settled' }
export const DEBT_STATUS = { CLEARED: 'cleared', NOT_CLEARED: 'not_cleared' }
export const DEBT_DIRECTION = { I_OWE: 'i_owe', OWES_ME: 'owes_me' }

export const FREQUENCIES = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
]
export const frequencyLabel = (id) => FREQUENCIES.find((f) => f.id === id)?.label ?? id

export const SELF_ID = 'self'

// Default credentials for the local admin gate. Changeable in Settings.
export const DEFAULT_ADMIN = { username: 'admin', password: 'admin' }

export const PAGE_SIZES = [10, 25, 50, 100]
