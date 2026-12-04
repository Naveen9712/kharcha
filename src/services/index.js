import { SCHEMA_VERSION } from '../constants'
import { createBackupService } from './backupService'
import { createCategoryService } from './categoryService'
import { createDebtService } from './debtService'
import { createExpenseService } from './expenseService'
import { createPeopleService } from './peopleService'
import { createRecurringService } from './recurringService'
import { loadSampleData } from './sampleData'
import { createAuthService, createSettingsService, DEFAULT_SETTINGS } from './settingsService'
import { createDatabase } from './storage/db'
import { createLocalStorageAdapter } from './storage/localStorageAdapter'
import { createApiServices } from './api'

/**
 * Wires every service to one database. To move to a real backend, pass a different
 * adapter (or replace individual services with API-backed versions exposing the same methods).
 */
export function createServices(adapter = createLocalStorageAdapter()) {
  const db = createDatabase(adapter)
  const categories = createCategoryService(db)

  async function seed(target) {
    await target.categories.replaceAll(categories.defaults())
    await target.setSettings({ ...DEFAULT_SETTINGS, ...((await target.getSettings()) || {}) })
    await target.setMeta({ schemaVersion: SCHEMA_VERSION, createdAt: new Date().toISOString(), nextSerial: 1 })
  }

  const people = createPeopleService(db)
  const recurring = createRecurringService(db, { people })

  // Serialise recurring generation so overlapping calls (StrictMode, focus + timer) can't double-create.
  let recurringQueue = Promise.resolve(0)
  const processDue = (day) => (recurringQueue = recurringQueue.then(() => recurring.processDue(day), () => recurring.processDue(day)))
  let initPromise = null

  const services = {
    db,
    persistent: adapter.persistent !== false,
    categories,
    people,
    expenses: createExpenseService(db, { people }),
    debts: createDebtService(db, { people }),
    recurring: { ...recurring, processDue },
    settings: createSettingsService(db),
    auth: createAuthService(db),
    backup: createBackupService(db, { seed }),
    init: () => (initPromise ??= db.init({ seed })),
    loadSampleData: (opts) => loadSampleData(db, opts),
    async storageInfo() {
      const meta = await db.getMeta()
      return { bytes: adapter.usageBytes ? await adapter.usageBytes() : null, schemaVersion: meta?.schemaVersion, createdAt: meta?.createdAt, nextSerial: meta?.nextSerial }
    },
  }
  return services
}

/**
 * The app uses the PHP API. The local (LocalStorage) services above are kept for the
 * unit tests and to read data saved by the earlier browser-only version (migration).
 */
let singleton = null
export const getServices = () => (singleton ??= createApiServices())
