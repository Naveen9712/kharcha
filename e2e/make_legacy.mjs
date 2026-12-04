// Builds LocalStorage contents exactly as the old browser-only version would have,
// using the app's own local services, and prints them as JSON.
import { createMemoryStorage } from '../src/services/storage/localStorageAdapter.js'
const mem = createMemoryStorage()
globalThis.localStorage = mem
const { createServices } = await import('../src/services/index.js')
const s = createServices()
await s.init?.()
const today = new Date().toISOString().slice(0, 10)
const cats = await s.categories.list()
const base = (extra) => ({ date: today, amountPaise: 84000, categoryId: cats[0].id, description: 'Old offline lunch', paymentMethod: 'upi', participants: [], splitStatus: 'not_split', splitMethod: 'equal', includeSelf: true, customShares: {}, settlementStatus: 'settled', ...extra })
await s.expenses.create(base())
await s.expenses.create(base({ amountPaise: 120000, categoryId: cats[1].id, description: 'Old offline cab with Kiran', paymentMethod: 'cash', participants: [{ key: 'k', name: 'Kiran' }], splitStatus: 'split', settlementStatus: 'not_settled' }))
await s.debts.create({ personName: 'Kiran', direction: 'i_owe', amountPaise: 50000, description: 'Old offline debt', date: today })
const out = {}
for (let i = 0; i < mem.length; i++) { const k = mem.key(i); out[k] = mem.getItem(k) }
console.log(JSON.stringify(out))
