import { generateId } from '../../utils/id'

/**
 * A generic async repository over one storage key holding an array of records.
 * Swap `adapter` for an API-backed adapter and every service keeps working.
 */
export function createCollection(adapter, key) {
  const load = async () => {
    const data = await adapter.read(key, [])
    return Array.isArray(data) ? data : []
  }
  const save = (records) => adapter.write(key, records)
  const now = () => new Date().toISOString()

  return {
    key,
    list: load,
    async getById(id) {
      return (await load()).find((r) => r.id === id) ?? null
    },
    async create(data) {
      const records = await load()
      const record = { ...data, id: data.id || generateId(), createdAt: data.createdAt || now(), updatedAt: now() }
      records.push(record)
      await save(records)
      return record
    },
    async createMany(items) {
      const records = await load()
      const created = items.map((data) => ({ ...data, id: data.id || generateId(), createdAt: data.createdAt || now(), updatedAt: now() }))
      await save([...records, ...created])
      return created
    },
    async update(id, patch) {
      const records = await load()
      const idx = records.findIndex((r) => r.id === id)
      if (idx === -1) throw new Error('Record not found')
      const updated = { ...records[idx], ...patch, id, createdAt: records[idx].createdAt, updatedAt: now() }
      records[idx] = updated
      await save(records)
      return updated
    },
    async updateWhere(predicate, updater) {
      const records = await load()
      let count = 0
      const next = records.map((r) => {
        if (!predicate(r)) return r
        count += 1
        return { ...updater(r), id: r.id, createdAt: r.createdAt, updatedAt: now() }
      })
      if (count) await save(next)
      return count
    },
    async remove(id) {
      const records = await load()
      const next = records.filter((r) => r.id !== id)
      if (next.length === records.length) return false
      await save(next)
      return true
    },
    async replaceAll(records) {
      await save(Array.isArray(records) ? records : [])
    },
  }
}
