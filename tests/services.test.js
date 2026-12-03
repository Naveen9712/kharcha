import { beforeEach, describe, expect, it } from 'vitest'
import { createServices } from '../src/services'
import { createLocalStorageAdapter, createMemoryStorage } from '../src/services/storage/localStorageAdapter'
import { todayISO, addDays, toISODate, fromISODate } from '../src/utils/date'

let s
let storage
const today = todayISO()
const past = (n) => toISODate(addDays(fromISODate(today), -n))

beforeEach(async () => {
  storage = createMemoryStorage()
  s = createServices(createLocalStorageAdapter({ storage }))
  await s.init()
})

const base = async (extra = {}) => {
  const cats = await s.categories.list()
  return { date: today, amountPaise: 90000, categoryId: cats[0].id, description: 'Dinner', paymentMethod: 'upi', participants: [], splitStatus: 'not_split', splitMethod: 'equal', includeSelf: true, customShares: {}, settlementStatus: 'settled', ...extra }
}

describe('expenses', () => {
  it('seeds 13 default categories and assigns increasing serials', async () => {
    expect(await s.categories.list()).toHaveLength(13)
    const a = await s.expenses.create(await base())
    const b = await s.expenses.create(await base())
    expect([a.serialNo, b.serialNo]).toEqual([1, 2])
    await s.expenses.remove(a.id)
    const c = await s.expenses.create(await base())
    expect(c.serialNo).toBe(3) // serials are never reused
  })

  it('creates new people from typed names and splits among multiple friends', async () => {
    const e = await s.expenses.create(await base({ participants: [{ key: 'a', name: 'Rahul' }, { key: 'b', name: 'priya' }], splitStatus: 'split', settlementStatus: 'not_settled' }))
    const people = await s.people.list()
    expect(people.map((p) => p.name).sort()).toEqual(['Rahul', 'priya'].sort())
    expect(e.shares).toHaveLength(3)
    expect(e.shares.reduce((a, x) => a + x.amountPaise, 0)).toBe(90000)
    expect(e.settlementStatus).toBe('not_settled')
    // second expense re-uses existing person case-insensitively
    await s.expenses.create(await base({ participants: [{ key: 'x', name: 'RAHUL' }] }))
    expect(await s.people.list()).toHaveLength(2)
  })

  it('per-person settle updates overall status', async () => {
    const e = await s.expenses.create(await base({ participants: [{ key: 'a', name: 'Rahul' }, { key: 'b', name: 'Priya' }], splitStatus: 'split', settlementStatus: 'not_settled' }))
    const [p1, p2] = e.people
    let u = await s.expenses.toggleShareSettled(e.id, p1)
    expect(u.settlementStatus).toBe('not_settled')
    u = await s.expenses.toggleShareSettled(e.id, p2)
    expect(u.settlementStatus).toBe('settled')
  })

  it('rejects future dates and bad custom splits without creating people', async () => {
    await expect(s.expenses.create(await base({ date: toISODate(addDays(fromISODate(today), 1)) }))).rejects.toThrow(/Future/)
    await expect(s.expenses.create(await base({ participants: [{ key: 'a', name: 'Ghost' }], splitStatus: 'split', splitMethod: 'custom', customShares: { self: 100, a: 100 } }))).rejects.toThrow()
    expect(await s.people.list()).toHaveLength(0)
  })

  it('custom split saves exact shares', async () => {
    const e = await s.expenses.create(await base({ participants: [{ key: 'a', name: 'Rahul' }], splitStatus: 'split', splitMethod: 'custom', customShares: { self: 30000, a: 60000 } }))
    expect(e.shares.find((x) => x.personId !== 'self').amountPaise).toBe(60000)
  })
})

describe('categories', () => {
  it('blocks deleting a used category unless reassigned', async () => {
    const [c1, c2] = await s.categories.list()
    const e = await s.expenses.create(await base({ categoryId: c1.id }))
    await expect(s.categories.remove(c1.id)).rejects.toThrow(/used by 1/)
    await s.categories.remove(c1.id, { reassignTo: c2.id })
    expect((await s.expenses.getById(e.id)).categoryId).toBe(c2.id)
  })
  it('manages subcategories and clears them from expenses on delete', async () => {
    const [c1] = await s.categories.list()
    const sub = await s.categories.addSubcategory(c1.id, 'Swiggy')
    await expect(s.categories.addSubcategory(c1.id, 'swiggy')).rejects.toThrow(/exists/)
    const e = await s.expenses.create(await base({ categoryId: c1.id, subcategoryId: sub.id }))
    await s.categories.removeSubcategory(c1.id, sub.id)
    expect((await s.expenses.getById(e.id)).subcategoryId).toBeNull()
  })
})

describe('recurring', () => {
  it('generates past-due occurrences once, never future ones', async () => {
    const cats = await s.categories.list()
    await s.recurring.create({ description: 'Gym', amountPaise: 150000, categoryId: cats[0].id, paymentMethod: 'upi', participants: [{ key: 'a', name: 'Arjun' }], splitStatus: 'split', splitMethod: 'equal', includeSelf: true, settlementStatus: 'not_settled', frequency: 'weekly', startDate: past(20) })
    const n = await s.recurring.processDue(today)
    expect(n).toBe(3) // days -20, -13, -6
    expect(await s.recurring.processDue(today)).toBe(0)
    const exps = await s.expenses.list()
    expect(exps.every((e) => e.date <= today && e.recurringId)).toBe(true)
    expect(exps[0].shares).toHaveLength(2)
  })
})

describe('debts', () => {
  it('records and clears a debt', async () => {
    const d = await s.debts.create({ personName: 'Sneha', direction: 'i_owe', amountPaise: 50000, description: 'Lunch', date: past(2) })
    expect(d.status).toBe('not_cleared')
    const u = await s.debts.setStatus(d.id, 'cleared')
    expect(u.clearedAt).toBeTruthy()
    await expect(s.debts.create({ personName: 'X', direction: 'i_owe', amountPaise: 100, date: toISODate(addDays(fromISODate(today), 3)) })).rejects.toThrow(/Future/)
  })
})

describe('auth', () => {
  it('logs in with admin/admin and supports password change', async () => {
    await expect(s.auth.login('admin', 'nope')).rejects.toThrow()
    const sess = await s.auth.login('admin', 'admin')
    expect(sess.usingDefault).toBe(true)
    await s.auth.changeCredentials({ currentPassword: 'admin', username: 'owner', newPassword: 'secret1' })
    await expect(s.auth.login('admin', 'admin')).rejects.toThrow()
    expect((await s.auth.login('owner', 'secret1')).username).toBe('owner')
  })
})

describe('backup', () => {
  it('round-trips, validates, merges without duplicates and replaces', async () => {
    await s.expenses.create(await base({ participants: [{ key: 'a', name: 'Rahul' }], splitStatus: 'split', settlementStatus: 'not_settled' }))
    await s.debts.create({ personName: 'Rahul', direction: 'owes_me', amountPaise: 1000, date: today })
    const backup = JSON.parse(JSON.stringify(await s.backup.exportData()))
    const v = s.backup.validate(backup)
    expect(v.valid).toBe(true)
    const merged = await s.backup.importData(v, 'merge')
    expect(merged.added.expenses).toBe(0)
    expect(await s.expenses.list()).toHaveLength(1)

    // Fresh store + replace
    const s2 = createServices(createLocalStorageAdapter({ storage: createMemoryStorage() }))
    await s2.init()
    await s2.backup.importData(s2.backup.validate(backup), 'replace')
    expect(await s2.expenses.list()).toHaveLength(1)
    const next = await s2.expenses.create({ ...(await base()), categoryId: (await s2.categories.list())[0].id })
    expect(next.serialNo).toBe(2)

    expect(s.backup.validate({ hello: 1 }).valid).toBe(false)
    const bad = JSON.parse(JSON.stringify(backup))
    bad.data.expenses[0].amountPaise = -5
    expect(s.backup.validate(bad).warnings[0]).toMatch(/invalid expense/)
  })
  it('clear all keeps login and re-seeds categories', async () => {
    await s.auth.changeCredentials({ currentPassword: 'admin', username: 'owner', newPassword: 'pw1234' })
    await s.expenses.create(await base())
    await s.backup.clearAll()
    expect(await s.expenses.list()).toHaveLength(0)
    expect(await s.categories.list()).toHaveLength(13)
    expect((await s.auth.login('owner', 'pw1234')).username).toBe('owner')
  })
})

describe('migrations', () => {
  it('upgrades v1 data (single person, no serials)', async () => {
    const st = createMemoryStorage()
    st.setItem('kharcha:meta', JSON.stringify({ schemaVersion: 1 }))
    st.setItem('kharcha:categories', JSON.stringify([{ id: 'c1', name: 'Food', color: '#f00' }]))
    st.setItem('kharcha:expenses', JSON.stringify([{ id: 'e1', date: '2026-01-01', amountPaise: 100, categoryId: 'c1', personId: 'p1', createdAt: '2026-01-01' }]))
    const s3 = createServices(createLocalStorageAdapter({ storage: st }))
    await s3.init()
    const [e] = await s3.expenses.list()
    expect(e).toMatchObject({ serialNo: 1, people: ['p1'], splitStatus: 'not_split' })
    expect((await s3.db.getMeta()).schemaVersion).toBe(2)
  })
})

describe('sample data', () => {
  it('loads a realistic history quickly', async () => {
    const t = Date.now()
    const n = await s.loadSampleData({ months: 12 })
    expect(n).toBeGreaterThan(500)
    expect(Date.now() - t).toBeLessThan(5000)
    const exps = await s.expenses.list()
    expect(exps.every((e) => e.date <= today)).toBe(true)
  })
})
