import { SELF_ID, SETTLEMENT_STATUS, SPLIT_STATUS } from '../constants'
import { computeShares, deriveSettlement } from '../utils/calculations/split'
import { todayISO } from '../utils/date'
import { validateExpense } from '../utils/validation'

export class ValidationError extends Error {
  constructor(errors) {
    super(Object.values(errors)[0] || 'Please fix the highlighted fields.')
    this.name = 'ValidationError'
    this.errors = errors
  }
}

/**
 * Pure: turn resolved form data into a stored expense record.
 * data.peopleIds: person ids (others, not you). data.customShares keyed by person id or SELF_ID.
 */
export function buildExpenseRecord(data, previous = null) {
  const peopleIds = [...new Set((data.peopleIds || []).filter(Boolean))]
  const isSplit = data.splitStatus === SPLIT_STATUS.SPLIT
  const base = {
    date: data.date,
    amountPaise: data.amountPaise,
    categoryId: data.categoryId,
    subcategoryId: data.subcategoryId || null,
    description: (data.description || '').trim(),
    paymentMethod: data.paymentMethod,
    notes: (data.notes || '').trim(),
    people: peopleIds,
    splitStatus: isSplit ? SPLIT_STATUS.SPLIT : SPLIT_STATUS.NOT_SPLIT,
    splitMethod: data.splitMethod === 'custom' ? 'custom' : 'equal',
    includeSelf: data.includeSelf !== false,
    recurringId: data.recurringId ?? previous?.recurringId ?? null,
  }
  if (!isSplit) {
    return { record: { ...base, shares: [], settlementStatus: data.settlementStatus === SETTLEMENT_STATUS.NOT_SETTLED ? SETTLEMENT_STATUS.NOT_SETTLED : SETTLEMENT_STATUS.SETTLED }, error: null }
  }
  const participants = [...(base.includeSelf ? [SELF_ID] : []), ...peopleIds]
  const { shares, error } = computeShares({ totalPaise: data.amountPaise, participants, method: base.splitMethod, customAmounts: data.customShares || {} })
  const wantSettled = data.settlementStatus === SETTLEMENT_STATUS.SETTLED
  const keepFlags = previous?.splitStatus === SPLIT_STATUS.SPLIT && previous.settlementStatus === SETTLEMENT_STATUS.NOT_SETTLED && !wantSettled
  const prevFlags = new Map((previous?.shares || []).map((s) => [s.personId, s.settled]))
  const finalShares = shares.map((s) => ({
    personId: s.key,
    amountPaise: s.amountPaise,
    settled: s.key === SELF_ID ? true : wantSettled ? true : keepFlags ? Boolean(prevFlags.get(s.key)) : false,
  }))
  return { record: { ...base, shares: finalShares, settlementStatus: deriveSettlement(finalShares) }, error }
}

export function createExpenseService(db, { people }) {
  async function resolveInput(input) {
    const participants = input.participants || []
    const ids = await people.resolve(participants)
    const keyToId = new Map(participants.map((p, i) => [p.key, ids[i]]))
    const customShares = {}
    for (const [key, val] of Object.entries(input.customShares || {})) {
      if (key === SELF_ID) customShares[SELF_ID] = val
      else if (keyToId.get(key)) customShares[keyToId.get(key)] = val
    }
    return { ...input, peopleIds: ids.filter(Boolean), customShares }
  }

  async function check(record) {
    const categories = await db.categories.list()
    const { valid, errors } = validateExpense(record, { categories, today: todayISO() })
    if (!valid) throw new ValidationError(errors)
  }

  return {
    list: () => db.expenses.list(),
    getById: (id) => db.expenses.getById(id),

    /** Validates before creating any new people so a bad form never leaves stray records. */
    async preValidate(input) {
      const categories = await db.categories.list()
      const fakeIds = (input.participants || []).map((p) => p.id || `tmp:${p.key}`)
      const customShares = {}
      for (const [k, v] of Object.entries(input.customShares || {})) {
        const p = (input.participants || []).find((x) => x.key === k)
        customShares[k === SELF_ID ? SELF_ID : p ? p.id || `tmp:${p.key}` : k] = v
      }
      const { record, error } = buildExpenseRecord({ ...input, peopleIds: fakeIds, customShares })
      const { errors } = validateExpense(record, { categories, today: todayISO() })
      if (error) errors.shares = error
      if (Object.keys(errors).length) throw new ValidationError(errors)
    },

    async create(input) {
      await this.preValidate(input)
      const data = await resolveInput(input)
      const { record, error } = buildExpenseRecord(data)
      if (error) throw new ValidationError({ shares: error })
      await check(record)
      const [serialNo] = await db.allocateSerials(1)
      return db.expenses.create({ ...record, serialNo })
    },

    async update(id, input) {
      const previous = await db.expenses.getById(id)
      if (!previous) throw new Error('Expense not found.')
      await this.preValidate(input)
      const data = await resolveInput(input)
      const { record, error } = buildExpenseRecord(data, previous)
      if (error) throw new ValidationError({ shares: error })
      await check(record)
      return db.expenses.update(id, { ...record, serialNo: previous.serialNo })
    },

    remove: (id) => db.expenses.remove(id),

    async removeMany(ids) {
      const set = new Set(ids)
      const all = await db.expenses.list()
      await db.expenses.replaceAll(all.filter((e) => !set.has(e.id)))
    },

    /** Overall settlement toggle (marks every other person's share). Works for non-split expenses too. */
    async setSettlement(id, status) {
      const e = await db.expenses.getById(id)
      if (!e) throw new Error('Expense not found.')
      const settled = status === SETTLEMENT_STATUS.SETTLED
      const shares = (e.shares || []).map((s) => ({ ...s, settled: s.personId === SELF_ID ? true : settled }))
      return db.expenses.update(id, { shares, settlementStatus: settled ? SETTLEMENT_STATUS.SETTLED : SETTLEMENT_STATUS.NOT_SETTLED })
    },

    async toggleShareSettled(id, personId) {
      const e = await db.expenses.getById(id)
      if (!e) throw new Error('Expense not found.')
      const shares = (e.shares || []).map((s) => (s.personId === personId ? { ...s, settled: !s.settled } : s))
      return db.expenses.update(id, { shares, settlementStatus: deriveSettlement(shares) })
    },

    /** Mark every unsettled share of one person as settled (e.g. "Settle up with Rahul"). */
    async settleAllWithPerson(personId) {
      return db.expenses.updateWhere(
        (e) => e.splitStatus === SPLIT_STATUS.SPLIT && e.shares?.some((s) => s.personId === personId && !s.settled),
        (e) => {
          const shares = e.shares.map((s) => (s.personId === personId ? { ...s, settled: true } : s))
          return { ...e, shares, settlementStatus: deriveSettlement(shares) }
        },
      )
    },
  }
}
