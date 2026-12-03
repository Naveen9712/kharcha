import { DEFAULT_CATEGORIES } from '../constants'
import { generateId, normalizeName } from '../utils/id'
import { validateName } from '../utils/validation'

export class InUseError extends Error {
  constructor(message, count) {
    super(message)
    this.name = 'InUseError'
    this.count = count
  }
}

export function createCategoryService(db) {
  const list = async () => (await db.categories.list()).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name))

  async function usage(id) {
    const [expenses, recurring] = await Promise.all([db.expenses.list(), db.recurring.list()])
    return { expenses: expenses.filter((e) => e.categoryId === id).length, recurring: recurring.filter((r) => r.categoryId === id).length }
  }

  async function getOrThrow(id) {
    const cat = await db.categories.getById(id)
    if (!cat) throw new Error('Category not found.')
    return cat
  }

  return {
    list,
    usage,
    defaults: () => DEFAULT_CATEGORIES.map((c, i) => ({ id: generateId(), name: c.name, color: c.color, icon: c.icon, order: i, isDefault: true, subcategories: [] })),

    async create({ name, color }) {
      const all = await db.categories.list()
      const err = validateName(name, { label: 'Category', existing: all })
      if (err) throw new Error(err)
      return db.categories.create({ name: normalizeName(name), color: color || '#64748b', order: all.length, isDefault: false, subcategories: [] })
    },

    async update(id, { name, color }) {
      const all = await db.categories.list()
      const err = validateName(name, { label: 'Category', existing: all, currentId: id })
      if (err) throw new Error(err)
      return db.categories.update(id, { name: normalizeName(name), color })
    },

    /** Deleting a used category requires `reassignTo` — expenses are never left orphaned. */
    async remove(id, { reassignTo } = {}) {
      const all = await db.categories.list()
      if (all.length <= 1) throw new Error('Keep at least one category.')
      const u = await usage(id)
      const used = u.expenses + u.recurring
      if (used && !reassignTo) throw new InUseError(`This category is used by ${u.expenses} expense(s) and ${u.recurring} recurring item(s).`, used)
      if (used) {
        if (reassignTo === id || !all.some((c) => c.id === reassignTo)) throw new Error('Choose a different category to move items to.')
        const move = (r) => ({ ...r, categoryId: reassignTo, subcategoryId: null })
        await db.expenses.updateWhere((e) => e.categoryId === id, move)
        await db.recurring.updateWhere((r) => r.categoryId === id, move)
      }
      return db.categories.remove(id)
    },

    async addSubcategory(categoryId, name) {
      const cat = await getOrThrow(categoryId)
      const subs = cat.subcategories || []
      const err = validateName(name, { label: 'Subcategory', existing: subs, max: 40 })
      if (err) throw new Error(err)
      const sub = { id: generateId(), name: normalizeName(name) }
      await db.categories.update(categoryId, { subcategories: [...subs, sub] })
      return sub
    },

    async renameSubcategory(categoryId, subId, name) {
      const cat = await getOrThrow(categoryId)
      const subs = cat.subcategories || []
      const err = validateName(name, { label: 'Subcategory', existing: subs, currentId: subId, max: 40 })
      if (err) throw new Error(err)
      await db.categories.update(categoryId, { subcategories: subs.map((s) => (s.id === subId ? { ...s, name: normalizeName(name) } : s)) })
    },

    /** Removing a subcategory keeps the expenses but clears their subcategory. */
    async removeSubcategory(categoryId, subId) {
      const cat = await getOrThrow(categoryId)
      await db.categories.update(categoryId, { subcategories: (cat.subcategories || []).filter((s) => s.id !== subId) })
      const clear = (r) => ({ ...r, subcategoryId: null })
      await db.expenses.updateWhere((e) => e.categoryId === categoryId && e.subcategoryId === subId, clear)
      await db.recurring.updateWhere((r) => r.categoryId === categoryId && r.subcategoryId === subId, clear)
    },
  }
}
