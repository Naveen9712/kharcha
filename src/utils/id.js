export function generateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export const formatSerial = (n) => (Number.isInteger(n) ? `#${String(n).padStart(4, '0')}` : '—')

export const normalizeName = (s) => (s || '').trim().replace(/\s+/g, ' ')
export const nameKey = (s) => normalizeName(s).toLowerCase()
