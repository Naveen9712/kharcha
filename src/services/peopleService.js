import { nameKey, normalizeName } from '../utils/id'
import { validateName } from '../utils/validation'
import { InUseError } from './categoryService'

export function createPeopleService(db) {
  const list = async () => (await db.people.list()).sort((a, b) => a.name.localeCompare(b.name))

  async function usage(id) {
    const [expenses, debts, recurring] = await Promise.all([db.expenses.list(), db.debts.list(), db.recurring.list()])
    return {
      expenses: expenses.filter((e) => e.people?.includes(id)).length,
      debts: debts.filter((d) => d.personId === id).length,
      recurring: recurring.filter((r) => r.people?.includes(id)).length,
    }
  }

  return {
    list,
    usage,
    async create({ name, phone = '', note = '' }) {
      const all = await db.people.list()
      const err = validateName(name, { label: 'Person', existing: all })
      if (err) throw new Error(err)
      return db.people.create({ name: normalizeName(name), phone: phone.trim(), note: note.trim() })
    },
    async update(id, { name, phone = '', note = '' }) {
      const all = await db.people.list()
      const err = validateName(name, { label: 'Person', existing: all, currentId: id })
      if (err) throw new Error(err)
      return db.people.update(id, { name: normalizeName(name), phone: phone.trim(), note: note.trim() })
    },
    async remove(id) {
      const u = await usage(id)
      const used = u.expenses + u.debts + u.recurring
      if (used) throw new InUseError(`This person is linked to ${u.expenses} expense(s), ${u.debts} debt(s) and ${u.recurring} recurring item(s). Remove them from those first.`, used)
      return db.people.remove(id)
    },
    /**
     * Resolve a mix of existing ids and typed names into person ids, creating new
     * people for unknown names (case-insensitive match on existing names).
     * entries: [{ id?: string, name?: string }]
     */
    async resolve(entries) {
      const all = await db.people.list()
      const byKey = new Map(all.map((p) => [nameKey(p.name), p]))
      const byId = new Map(all.map((p) => [p.id, p]))
      const toCreate = []
      const result = []
      for (const entry of entries) {
        if (entry.id && byId.has(entry.id)) {
          result.push(entry.id)
          continue
        }
        const n = normalizeName(entry.name)
        if (!n) {
          result.push(null)
          continue
        }
        const existing = byKey.get(nameKey(n))
        if (existing) result.push(existing.id)
        else {
          const placeholder = { name: n }
          toCreate.push(placeholder)
          byKey.set(nameKey(n), placeholder)
          result.push(placeholder)
        }
      }
      if (toCreate.length) {
        const created = await db.people.createMany(toCreate.map((p) => ({ name: p.name, phone: '', note: '' })))
        toCreate.forEach((p, i) => (p.id = created[i].id))
      }
      // Aligned with `entries` (null for blank names) so callers can map keys → ids.
      return result.map((r) => (r == null || typeof r === 'string' ? r : r.id))
    },
  }
}
