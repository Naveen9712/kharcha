import { createCollection } from './collection'
import { runMigrations } from './migrations'

/**
 * Centralised data access layer. The rest of the app only ever talks to this
 * object (through the services), never to localStorage directly.
 */
export function createDatabase(adapter) {
  const db = {
    adapter,
    expenses: createCollection(adapter, 'expenses'),
    categories: createCollection(adapter, 'categories'),
    people: createCollection(adapter, 'people'),
    debts: createCollection(adapter, 'debts'),
    recurring: createCollection(adapter, 'recurring'),

    getMeta: () => adapter.read('meta', null),
    async setMeta(patch) {
      const current = (await adapter.read('meta', {})) || {}
      const next = { ...current, ...patch }
      await adapter.write('meta', next)
      return next
    },
    getSettings: () => adapter.read('settings', null),
    setSettings: (value) => adapter.write('settings', value),
    getAuth: () => adapter.read('auth', null),
    setAuth: (value) => adapter.write('auth', value),
    getSession: () => adapter.read('session', null),
    setSession: (value) => (value ? adapter.write('session', value) : adapter.remove('session')),

    /** Reserve `count` consecutive transaction serial numbers. */
    async allocateSerials(count = 1) {
      const meta = (await adapter.read('meta', {})) || {}
      const start = Number.isInteger(meta.nextSerial) && meta.nextSerial > 0 ? meta.nextSerial : 1
      await adapter.write('meta', { ...meta, nextSerial: start + count })
      return Array.from({ length: count }, (_, i) => start + i)
    },

    async init({ seed }) {
      const meta = await adapter.read('meta', null)
      if (!meta) {
        await seed(db)
        return { freshInstall: true }
      }
      await runMigrations(db, meta)
      return { freshInstall: false }
    },
  }
  return db
}
