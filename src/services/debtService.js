import { DEBT_DIRECTION, DEBT_STATUS } from '../constants'
import { todayISO } from '../utils/date'
import { validateDebt } from '../utils/validation'
import { ValidationError } from './expenseService'

export function createDebtService(db, { people }) {
  async function build(input) {
    const [personId] = input.personId ? [input.personId] : await people.resolve([{ name: input.personName }])
    return {
      personId: personId || null,
      direction: input.direction === DEBT_DIRECTION.OWES_ME ? DEBT_DIRECTION.OWES_ME : DEBT_DIRECTION.I_OWE,
      amountPaise: input.amountPaise,
      description: (input.description || '').trim(),
      date: input.date,
      dueDate: input.dueDate || null,
      status: input.status === DEBT_STATUS.CLEARED ? DEBT_STATUS.CLEARED : DEBT_STATUS.NOT_CLEARED,
    }
  }
  async function validated(input) {
    // Validate without creating a person first.
    const probe = { ...input, personId: input.personId || (input.personName?.trim() ? 'pending' : null) }
    const v = validateDebt({ ...probe, direction: probe.direction, status: probe.status || DEBT_STATUS.NOT_CLEARED }, { today: todayISO() })
    if (!v.valid) throw new ValidationError(v.errors)
    return build(input)
  }

  return {
    list: () => db.debts.list(),
    async create(input) {
      const d = await validated(input)
      return db.debts.create({ ...d, clearedAt: d.status === DEBT_STATUS.CLEARED ? new Date().toISOString() : null })
    },
    async update(id, input) {
      const prev = await db.debts.getById(id)
      if (!prev) throw new Error('Debt not found.')
      const d = await validated(input)
      const clearedAt = d.status === DEBT_STATUS.CLEARED ? prev.clearedAt || new Date().toISOString() : null
      return db.debts.update(id, { ...d, clearedAt })
    },
    async setStatus(id, status) {
      return db.debts.update(id, { status, clearedAt: status === DEBT_STATUS.CLEARED ? new Date().toISOString() : null })
    },
    remove: (id) => db.debts.remove(id),
  }
}
