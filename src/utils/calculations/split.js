import { SELF_ID } from '../../constants'
import { splitEvenly, sumPaise } from '../currency'

/**
 * Compute share amounts for a split.
 * participants: array of keys (SELF_ID first if included). customAmounts: { [key]: paise }.
 * Returns { shares: [{ key, amountPaise }], error }.
 */
export function computeShares({ totalPaise, participants, method = 'equal', customAmounts = {} }) {
  if (!participants.length) return { shares: [], error: 'Add at least one person to split with.' }
  if (method === 'equal') {
    const parts = splitEvenly(totalPaise, participants.length)
    return { shares: participants.map((key, i) => ({ key, amountPaise: parts[i] })), error: null }
  }
  const shares = participants.map((key) => ({ key, amountPaise: Number.isInteger(customAmounts[key]) ? customAmounts[key] : 0 }))
  if (shares.some((s) => s.amountPaise < 0)) return { shares, error: 'Share amounts cannot be negative.' }
  const sum = sumPaise(shares.map((s) => s.amountPaise))
  if (sum !== totalPaise) return { shares, error: `Shares add up to ${sum / 100} but the total is ${totalPaise / 100}.`, difference: totalPaise - sum }
  return { shares, error: null }
}

/** Unsettled amount other people owe you on one expense. */
export function outstandingOnExpense(expense) {
  if (expense.splitStatus !== 'split' || !Array.isArray(expense.shares)) return 0
  return sumPaise(expense.shares.filter((s) => s.personId !== SELF_ID && !s.settled).map((s) => s.amountPaise))
}

/** Your own share of an expense (full amount when not split or when you are not a participant). */
export function selfShareOf(expense) {
  if (expense.splitStatus !== 'split' || !Array.isArray(expense.shares)) return expense.amountPaise
  const self = expense.shares.find((s) => s.personId === SELF_ID)
  return self ? self.amountPaise : 0
}

export function deriveSettlement(shares) {
  const others = (shares || []).filter((s) => s.personId !== SELF_ID)
  if (!others.length) return 'settled'
  return others.every((s) => s.settled) ? 'settled' : 'not_settled'
}
