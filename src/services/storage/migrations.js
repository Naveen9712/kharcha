import { SCHEMA_VERSION, SELF_ID } from '../../constants'

/**
 * Ordered schema migrations. Each entry upgrades data from (version - 1) to `version`.
 * Add a new entry and bump SCHEMA_VERSION whenever the stored shape changes.
 */
export const MIGRATIONS = [
  {
    version: 2,
    description: 'Single person → people[], split/settlement fields, serial numbers, subcategories',
    async up(db) {
      const categories = await db.categories.list()
      await db.categories.replaceAll(categories.map((c) => ({ ...c, subcategories: Array.isArray(c.subcategories) ? c.subcategories : [] })))

      const expenses = await db.expenses.list()
      const sorted = [...expenses].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
      let serial = 1
      const serialById = new Map(sorted.map((e) => [e.id, Number.isInteger(e.serialNo) ? e.serialNo : serial++]))
      const maxSerial = Math.max(0, ...serialById.values())
      await db.expenses.replaceAll(
        expenses.map((e) => ({
          ...e,
          serialNo: serialById.get(e.id),
          people: Array.isArray(e.people) ? e.people : e.personId ? [e.personId] : [],
          subcategoryId: e.subcategoryId ?? null,
          splitStatus: e.splitStatus ?? 'not_split',
          splitMethod: e.splitMethod ?? 'equal',
          includeSelf: e.includeSelf ?? true,
          shares: Array.isArray(e.shares) ? e.shares : [],
          settlementStatus: e.settlementStatus ?? 'settled',
          recurringId: e.recurringId ?? null,
        })),
      )
      await db.setMeta({ nextSerial: maxSerial + 1 })
    },
  },
]

export async function runMigrations(db, meta) {
  let version = Number(meta?.schemaVersion) || 1
  for (const m of MIGRATIONS) {
    if (m.version > version) {
      await m.up(db)
      version = m.version
      await db.setMeta({ schemaVersion: version, migratedAt: new Date().toISOString() })
    }
  }
  if (version < SCHEMA_VERSION) await db.setMeta({ schemaVersion: SCHEMA_VERSION })
}

export { SELF_ID }
