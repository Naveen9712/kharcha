import { validateBackup } from './backupService'
import { createDatabase } from './storage/db'
import { createLocalStorageAdapter } from './storage/localStorageAdapter'

/**
 * Data saved by the earlier browser-only version lives in this browser's LocalStorage.
 * These helpers READ it (never seed or change it), import it into the signed-in account,
 * and only delete it when the user explicitly asks.
 */
const adapter = () => createLocalStorageAdapter()
const MARKER_KEY = 'migration'

export async function inspectLocalData() {
  try {
    const a = adapter()
    if (!a.persistent) return null
    const db = createDatabase(a)
    const meta = await db.getMeta()
    if (!meta) return null
    const [expenses, people, debts, recurring, categories] = await Promise.all([db.expenses.list(), db.people.list(), db.debts.list(), db.recurring.list(), db.categories.list()])
    const counts = { expenses: expenses.length, people: people.length, debts: debts.length, recurring: recurring.length, categories: categories.length }
    if (!counts.expenses && !counts.people && !counts.debts && !counts.recurring) return null
    const marker = await a.read(MARKER_KEY, null)
    return { counts, migratedTo: marker?.username ?? null, migratedAt: marker?.at ?? null }
  } catch {
    return null
  }
}

/** The local data as a standard Kharcha backup object (same format as Export backup). */
export async function exportLocalBackup() {
  const db = createDatabase(adapter())
  const [expenses, categories, people, debts, recurring, settings, meta] = await Promise.all([
    db.expenses.list(),
    db.categories.list(),
    db.people.list(),
    db.debts.list(),
    db.recurring.list(),
    db.getSettings(),
    db.getMeta(),
  ])
  return {
    app: 'Kharcha',
    type: 'kharcha-backup',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    data: { expenses, categories, people, debts, recurring, settings, meta: { nextSerial: meta?.nextSerial } },
  }
}

/** Import local data into the account (merge — nothing on the server is overwritten). */
export async function migrateLocalData(services, username) {
  const backup = JSON.parse(JSON.stringify(await exportLocalBackup()))
  const v = validateBackup(backup)
  if (!v.valid) throw new Error(v.errors.join(' '))
  const result = await services.backup.importData(v, 'merge')
  await adapter().write(MARKER_KEY, { username, at: new Date().toISOString(), added: result.added })
  return result
}

/** Explicit, user-confirmed removal of the old local copy (UI preferences are kept). */
export async function removeLocalData() {
  await adapter().clearAll()
}
