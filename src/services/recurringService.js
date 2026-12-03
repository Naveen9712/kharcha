import { SELF_ID } from '../constants'
import { dueOccurrences, occurrenceDate } from '../utils/calculations/recurring'
import { todayISO } from '../utils/date'
import { validateRecurring } from '../utils/validation'
import { buildExpenseRecord, ValidationError } from './expenseService'

/**
 * Recurring templates generate real expenses on/after their due date (never ahead of time).
 * Occurrences are indexed from the start date so monthly/yearly dates never drift.
 */
export function createRecurringService(db, { people }) {
  async function resolve(input) {
    const participants = input.participants || []
    const ids = await people.resolve(participants)
    const keyToId = new Map(participants.map((p, i) => [p.key, ids[i]]))
    const customShares = {}
    for (const [key, val] of Object.entries(input.customShares || {})) {
      if (key === SELF_ID) customShares[SELF_ID] = val
      else if (keyToId.get(key)) customShares[keyToId.get(key)] = val
    }
    return {
      description: (input.description || '').trim(),
      amountPaise: input.amountPaise,
      categoryId: input.categoryId,
      subcategoryId: input.subcategoryId || null,
      paymentMethod: input.paymentMethod,
      notes: (input.notes || '').trim(),
      people: ids.filter(Boolean),
      splitStatus: input.splitStatus,
      splitMethod: input.splitMethod,
      includeSelf: input.includeSelf !== false,
      customShares,
      settlementStatus: input.settlementStatus,
      frequency: input.frequency,
      startDate: input.startDate,
      endDate: input.endDate || null,
    }
  }

  async function validate(input) {
    const categories = await db.categories.list()
    const probe = { ...input, people: (input.participants || []).map((p) => p.id || p.name) }
    const v = validateRecurring(probe, { categories })
    if (!v.valid) throw new ValidationError(v.errors)
    // Also verify the split itself is valid (custom shares add up etc.).
    const { error } = buildExpenseRecord({ ...input, date: input.startDate, peopleIds: probe.people, customShares: remapShares(input) })
    if (error) throw new ValidationError({ shares: error })
  }

  function remapShares(input) {
    const out = {}
    for (const [k, v] of Object.entries(input.customShares || {})) {
      if (k === SELF_ID) out[SELF_ID] = v
      else {
        const p = (input.participants || []).find((x) => x.key === k)
        if (p) out[p.id || p.name] = v
      }
    }
    return out
  }

  /** First occurrence index strictly after `afterISO`. */
  function firstIndexAfter(t, afterISO) {
    if (!afterISO) return 0
    let n = 0
    while (occurrenceDate(t.startDate, t.frequency, n) <= afterISO && n < 100000) n += 1
    return n
  }

  /** First occurrence index on/after `onOrAfterISO`. */
  function firstIndexFrom(t, onOrAfterISO) {
    let n = 0
    while (occurrenceDate(t.startDate, t.frequency, n) < onOrAfterISO && n < 100000) n += 1
    return n
  }

  return {
    list: () => db.recurring.list(),

    async create(input) {
      await validate(input)
      const data = await resolve(input)
      return db.recurring.create({ ...data, active: true, nextIndex: 0, generatedCount: 0, lastGeneratedDate: null })
    },

    async update(id, input) {
      const prev = await db.recurring.getById(id)
      if (!prev) throw new Error('Recurring expense not found.')
      await validate(input)
      const data = await resolve(input)
      const scheduleChanged = data.startDate !== prev.startDate || data.frequency !== prev.frequency
      const nextIndex = scheduleChanged ? firstIndexAfter(data, prev.lastGeneratedDate) : prev.nextIndex
      return db.recurring.update(id, { ...data, nextIndex })
    },

    /** Pausing stops generation. Resuming skips occurrences missed while paused. */
    async setActive(id, active, today = todayISO()) {
      const t = await db.recurring.getById(id)
      if (!t) throw new Error('Recurring expense not found.')
      const patch = { active }
      if (active && !t.active) patch.nextIndex = Math.max(t.nextIndex ?? 0, firstIndexFrom(t, today))
      return db.recurring.update(id, patch)
    },

    remove: (id) => db.recurring.remove(id),

    /** Generate every due occurrence up to today. Returns the number of expenses created. */
    async processDue(today = todayISO()) {
      const templates = await db.recurring.list()
      let created = 0
      for (const t of templates) {
        if (!t.active) continue
        const due = dueOccurrences(t, today)
        if (!due.length) continue
        const records = due
          .map(({ date }) =>
            buildExpenseRecord({
              ...t,
              date,
              peopleIds: t.people,
              customShares: t.customShares,
              recurringId: t.id,
            }).record,
          )
        const serials = await db.allocateSerials(records.length)
        await db.expenses.createMany(records.map((r, i) => ({ ...r, serialNo: serials[i] })))
        const last = due[due.length - 1]
        await db.recurring.update(t.id, {
          nextIndex: last.index + 1,
          generatedCount: (t.generatedCount || 0) + records.length,
          lastGeneratedDate: last.date,
        })
        created += records.length
      }
      return created
    },
  }
}
