import { SELF_ID } from '../constants'
import { addDays, fromISODate, toISODate, todayISO } from '../utils/date'
import { buildExpenseRecord } from './expenseService'

/**
 * Optional demo data for trying the app — only offered when there are no expenses yet.
 * Kept out of all business logic; it writes ordinary records through the same builder.
 */
const PEOPLE = ['Rahul', 'Priya', 'Arjun', 'Sneha', 'Mom']
const TEMPLATES = [
  { cat: 'Food', sub: 'Swiggy / Zomato', desc: ['Dinner order', 'Biryani', 'Lunch order'], min: 180, max: 650, pm: 'upi', p: 0.35 },
  { cat: 'Food', sub: 'Chai & snacks', desc: ['Chai', 'Samosa & chai', 'Coffee'], min: 20, max: 120, pm: 'cash', p: 0.45 },
  { cat: 'Groceries', sub: 'Vegetables', desc: ['Vegetables', 'Fruits', 'Milk & curd'], min: 60, max: 450, pm: 'upi', p: 0.3 },
  { cat: 'Groceries', sub: 'Monthly ration', desc: ['BigBasket order', 'DMart run'], min: 1200, max: 3800, pm: 'debit_card', p: 0.04 },
  { cat: 'Travel', sub: 'Cab / Auto', desc: ['Uber ride', 'Auto', 'Ola ride'], min: 60, max: 420, pm: 'upi', p: 0.3 },
  { cat: 'Travel', sub: 'Fuel', desc: ['Petrol'], min: 400, max: 1500, pm: 'credit_card', p: 0.06 },
  { cat: 'Shopping', sub: 'Clothes', desc: ['T-shirts', 'Jeans', 'Kurta'], min: 600, max: 3200, pm: 'credit_card', p: 0.04 },
  { cat: 'Shopping', sub: 'Electronics', desc: ['Earphones', 'Phone cover', 'Charger'], min: 300, max: 2500, pm: 'credit_card', p: 0.02 },
  { cat: 'Entertainment', sub: 'Movies', desc: ['Movie tickets', 'Popcorn & movie'], min: 250, max: 900, pm: 'upi', p: 0.05, social: true },
  { cat: 'Friends', sub: 'Outings', desc: ['Dinner with friends', 'Cafe hangout', 'Weekend trip share'], min: 400, max: 2600, pm: 'upi', p: 0.06, social: true },
  { cat: 'Health', sub: 'Medicines', desc: ['Pharmacy', 'Vitamins'], min: 120, max: 900, pm: 'upi', p: 0.04 },
  { cat: 'Education', sub: 'Courses', desc: ['Online course', 'Books'], min: 300, max: 2500, pm: 'debit_card', p: 0.015 },
  { cat: 'Family', sub: 'Gifts', desc: ['Gift for Mom', 'Sweets for family'], min: 300, max: 2000, pm: 'upi', p: 0.02, family: true },
]

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export async function loadSampleData(db, { months = 8, seed = 42 } = {}) {
  const rand = rng(seed)
  const pick = (arr) => arr[Math.floor(rand() * arr.length)]
  const categories = await db.categories.list()
  const byName = new Map(categories.map((c) => [c.name, c]))

  // Subcategories used by the templates
  const subIds = new Map()
  const updated = categories.map((c) => ({ ...c, subcategories: [...(c.subcategories || [])] }))
  for (const t of TEMPLATES) {
    const c = updated.find((x) => x.name === t.cat)
    if (!c) continue
    let s = c.subcategories.find((x) => x.name === t.sub)
    if (!s) {
      s = { id: `${c.id}-${t.sub.replace(/\W+/g, '-').toLowerCase()}`, name: t.sub }
      c.subcategories.push(s)
    }
    subIds.set(`${t.cat}:${t.sub}`, s.id)
  }
  await db.categories.replaceAll(updated)

  const people = await db.people.createMany(PEOPLE.map((name) => ({ name, phone: '', note: '' })))
  const friends = people.filter((p) => p.name !== 'Mom')
  const mom = people.find((p) => p.name === 'Mom')

  const today = todayISO()
  const start = addDays(fromISODate(today), -Math.round(months * 30.4))
  const records = []
  for (let d = start; toISODate(d) <= today; d = addDays(d, 1)) {
    const iso = toISODate(d)
    const weekend = [0, 6].includes(d.getDay())
    for (const t of TEMPLATES) {
      if (rand() > t.p * (weekend && t.social ? 2.2 : 1)) continue
      const cat = byName.get(t.cat)
      if (!cat) continue
      const rupees = Math.round(t.min + rand() * (t.max - t.min))
      const amountPaise = rupees * 100 + (rand() < 0.2 ? Math.floor(rand() * 100) : 0)
      let peopleIds = []
      let splitStatus = 'not_split'
      let settlementStatus = 'settled'
      if (t.social) {
        peopleIds = [...friends].sort(() => rand() - 0.5).slice(0, 1 + Math.floor(rand() * 3)).map((p) => p.id)
        splitStatus = rand() < 0.75 ? 'split' : 'not_split'
        const ageDays = (fromISODate(today) - d) / 864e5
        settlementStatus = splitStatus === 'split' && ageDays < 25 && rand() < 0.6 ? 'not_settled' : 'settled'
      } else if (t.family && mom) peopleIds = [mom.id]
      const { record } = buildExpenseRecord({
        date: iso,
        amountPaise,
        categoryId: cat.id,
        subcategoryId: subIds.get(`${t.cat}:${t.sub}`) || null,
        description: pick(t.desc),
        paymentMethod: rand() < 0.15 ? pick(['cash', 'upi', 'debit_card', 'credit_card']) : t.pm,
        notes: '',
        peopleIds,
        splitStatus,
        splitMethod: 'equal',
        includeSelf: true,
        settlementStatus,
      })
      records.push({ ...record, createdAt: `${iso}T12:00:00.000Z` })
    }
  }
  // Monthly bills
  const rent = byName.get('Rent')
  const bills = byName.get('Bills')
  for (let d = new Date(start.getFullYear(), start.getMonth() + 1, 1); toISODate(d) <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const iso = toISODate(d)
    if (rent) records.push({ ...buildExpenseRecord({ date: iso, amountPaise: 1800000, categoryId: rent.id, description: 'House rent', paymentMethod: 'bank_transfer', peopleIds: [], splitStatus: 'not_split', settlementStatus: 'settled' }).record, createdAt: `${iso}T09:00:00.000Z` })
    const billDay = toISODate(addDays(d, 4))
    if (bills && billDay <= today) records.push({ ...buildExpenseRecord({ date: billDay, amountPaise: 89900 + Math.floor(rand() * 60000), categoryId: bills.id, description: 'Electricity bill', paymentMethod: 'upi', peopleIds: [], splitStatus: 'not_split', settlementStatus: 'settled' }).record, createdAt: `${billDay}T09:00:00.000Z` })
  }
  records.sort((a, b) => a.date.localeCompare(b.date))
  const serials = await db.allocateSerials(records.length)
  await db.expenses.createMany(records.map((r, i) => ({ ...r, serialNo: serials[i] })))

  await db.debts.createMany([
    { personId: friends[0].id, direction: 'i_owe', amountPaise: 250000, description: 'Borrowed for concert tickets', date: toISODate(addDays(fromISODate(today), -12)), dueDate: toISODate(addDays(fromISODate(today), 1)), status: 'not_cleared', clearedAt: null },
    { personId: friends[1].id, direction: 'owes_me', amountPaise: 500000, description: 'Lent for laptop repair', date: toISODate(addDays(fromISODate(today), -40)), dueDate: toISODate(addDays(fromISODate(today), -5)), status: 'not_cleared', clearedAt: null },
    { personId: friends[2].id, direction: 'owes_me', amountPaise: 120000, description: 'Train ticket', date: toISODate(addDays(fromISODate(today), -70)), dueDate: null, status: 'cleared', clearedAt: new Date().toISOString() },
  ])

  const ent = byName.get('Entertainment')
  if (ent) {
    const startDate = toISODate(addDays(fromISODate(today), -95))
    await db.recurring.create({
      description: 'Netflix (shared)',
      amountPaise: 64900,
      categoryId: ent.id,
      subcategoryId: null,
      paymentMethod: 'credit_card',
      notes: '',
      people: [friends[0].id, friends[1].id],
      splitStatus: 'split',
      splitMethod: 'equal',
      includeSelf: true,
      customShares: {},
      settlementStatus: 'not_settled',
      frequency: 'monthly',
      startDate,
      endDate: null,
      active: true,
      nextIndex: 0,
      generatedCount: 0,
      lastGeneratedDate: null,
    })
  }
  return records.length
}

export { SELF_ID }
