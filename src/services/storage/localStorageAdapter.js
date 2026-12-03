import { STORAGE_NAMESPACE } from '../../constants'

export class StorageError extends Error {
  constructor(message, cause) {
    super(message)
    this.name = 'StorageError'
    this.cause = cause
  }
}

/** In-memory Storage-compatible object — used in tests and when localStorage is unavailable (e.g. private mode). */
export function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size
    },
    clear: () => map.clear(),
  }
}

function resolveStorage() {
  try {
    const ls = globalThis.localStorage
    const probe = `${STORAGE_NAMESPACE}:__probe__`
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return { storage: ls, persistent: true }
  } catch {
    return { storage: createMemoryStorage(), persistent: false }
  }
}

export function safeParse(raw, fallback) {
  if (raw == null) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

/**
 * Key/value adapter. Everything above this layer is async so it can be swapped
 * for a REST / Supabase / Firebase adapter exposing the same four methods.
 */
export function createLocalStorageAdapter({ namespace = STORAGE_NAMESPACE, storage } = {}) {
  const resolved = storage ? { storage, persistent: true } : resolveStorage()
  const backing = resolved.storage
  const k = (key) => `${namespace}:${key}`

  return {
    persistent: resolved.persistent,
    async read(key, fallback = null) {
      return safeParse(backing.getItem(k(key)), fallback)
    },
    async write(key, value) {
      try {
        backing.setItem(k(key), JSON.stringify(value))
      } catch (err) {
        const quota = err && (err.name === 'QuotaExceededError' || err.code === 22)
        throw new StorageError(
          quota ? 'Browser storage is full. Export a backup and remove old data.' : 'Could not save data to browser storage.',
          err,
        )
      }
    },
    async remove(key) {
      backing.removeItem(k(key))
    },
    async clearAll() {
      const keys = []
      for (let i = 0; i < backing.length; i += 1) {
        const key = backing.key(i)
        if (key && key.startsWith(`${namespace}:`)) keys.push(key)
      }
      keys.forEach((key) => backing.removeItem(key))
    },
    async usageBytes() {
      let total = 0
      for (let i = 0; i < backing.length; i += 1) {
        const key = backing.key(i)
        if (key && key.startsWith(`${namespace}:`)) total += (key.length + (backing.getItem(key) || '').length) * 2
      }
      return total
    },
  }
}
