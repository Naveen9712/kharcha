import { APP_NAME, DEBT_DIRECTION, DEBT_STATUS, PAYMENT_METHOD_IDS, SCHEMA_VERSION, SELF_ID } from '../constants'
import { isValidISODate } from '../utils/date'
import { nameKey } from '../utils/id'

const BACKUP_TYPE = 'kharcha-backup'
const isStr = (v) => typeof v === 'string' && v.length > 0
const isPaise = (v) => Number.isInteger(v) && v > 0

function normaliseExpense(e) {
  return {
    ...e,
    people: Array.isArray(e.people) ? e.people.filter(isStr) : e.personId ? [e.personId] : [],
    subcategoryId: e.subcategoryId ?? null,
    splitStatus: e.splitStatus === 'split' ? 'split' : 'not_split',
    splitMethod: e.splitMethod === 'custom' ? 'custom' : 'equal',
    includeSelf: e.includeSelf !== false,
    shares: Array.isArray(e.shares) ? e.shares : [],
    settlementStatus: e.settlementStatus === 'not_settled' ? 'not_settled' : 'settled',
    notes: e.notes ?? '',
    recurringId: e.recurringId ?? null,
  }
}

/**
 * Validate a parsed backup object. Returns { valid, errors, warnings, data, summary }.
 * Records that are individually broken are dropped (and reported) rather than failing the whole file.
 */
export function validateBackup(json) {
  const errors = []
  const warnings = []
  if (!json || typeof json !== 'object') return { valid: false, errors: ['File is not a JSON object.'], warnings }
  if (json.type !== BACKUP_TYPE) errors.push(`This is not a ${APP_NAME} backup file.`)
  if (Number(json.schemaVersion) > SCHEMA_VERSION) errors.push('This backup was made by a newer version of the app.')
  const d = json.data
  if (!d || typeof d !== 'object') errors.push('Backup has no data section.')
  if (errors.length) return { valid: false, errors, warnings }

  for (const key of ['expenses', 'categories', 'people', 'debts', 'recurring']) {
    if (d[key] != null && !Array.isArray(d[key])) errors.push(`"${key}" must be a list.`)
  }
  if (errors.length) return { valid: false, errors, warnings }

  const categories = (d.categories || []).filter((c) => isStr(c?.id) && isStr(c?.name)).map((c) => ({ ...c, subcategories: Array.isArray(c.subcategories) ? c.subcategories.filter((s) => isStr(s?.id) && isStr(s?.name)) : [] }))
  if (!categories.length) errors.push('Backup contains no categories.')
  const people = (d.people || []).filter((p) => isStr(p?.id) && isStr(p?.name))
  const catIds = new Set(categories.map((c) => c.id))
  const personIds = new Set(people.map((p) => p.id))

  let dropped = 0
  let unlinkedPeople = 0
  const expenses = []
  for (const raw of d.expenses || []) {
    if (!raw || !isStr(raw.id) || !isValidISODate(raw.date) || !isPaise(raw.amountPaise) || !catIds.has(raw.categoryId) || !PAYMENT_METHOD_IDS.includes(raw.paymentMethod)) {
      dropped += 1
      continue
    }
    const e = normaliseExpense(raw)
    const known = e.people.filter((id) => personIds.has(id))
    if (known.length !== e.people.length) unlinkedPeople += 1
    e.people = known
    if (e.splitStatus === 'split') {
      e.shares = e.shares.filter((s) => s && (s.personId === SELF_ID || personIds.has(s.personId)) && Number.isInteger(s.amountPaise))
      const sum = e.shares.reduce((a, s) => a + s.amountPaise, 0)
      if (sum !== e.amountPaise || !e.shares.some((s) => s.personId !== SELF_ID)) {
        e.splitStatus = 'not_split'
        e.shares = []
      }
    }
    const cat = categories.find((c) => c.id === e.categoryId)
    if (e.subcategoryId && !cat.subcategories.some((s) => s.id === e.subcategoryId)) e.subcategoryId = null
    expenses.push(e)
  }
  if (dropped) warnings.push(`${dropped} invalid expense record(s) will be skipped.`)
  if (unlinkedPeople) warnings.push(`${unlinkedPeople} expense(s) referenced unknown people; those links will be removed.`)

  const debts = (d.debts || []).filter((x) => isStr(x?.id) && isPaise(x.amountPaise) && isValidISODate(x.date) && personIds.has(x.personId) && Object.values(DEBT_DIRECTION).includes(x.direction) && Object.values(DEBT_STATUS).includes(x.status))
  if (debts.length !== (d.debts || []).length) warnings.push(`${(d.debts || []).length - debts.length} invalid debt record(s) will be skipped.`)
  const recurring = (d.recurring || []).filter((x) => isStr(x?.id) && isPaise(x.amountPaise) && isValidISODate(x.startDate) && catIds.has(x.categoryId)).map((r) => ({ ...r, people: (r.people || []).filter((id) => personIds.has(id)) }))
  if (recurring.length !== (d.recurring || []).length) warnings.push(`${(d.recurring || []).length - recurring.length} invalid recurring record(s) will be skipped.`)

  const future = expenses.filter((e) => e.date > new Date().toISOString().slice(0, 10)).length
  if (future) warnings.push(`${future} expense(s) are dated in the future; they are kept but excluded from analytics until that date.`)

  const data = { expenses, categories, people, debts, recurring, settings: d.settings && typeof d.settings === 'object' ? d.settings : null, meta: d.meta || {} }
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data,
    exportedAt: json.exportedAt,
    summary: { expenses: expenses.length, categories: categories.length, people: people.length, debts: debts.length, recurring: recurring.length },
  }
}

export function createBackupService(db, { seed }) {
  return {
    async exportData() {
      const [expenses, categories, people, debts, recurring, settings, meta] = await Promise.all([
        db.expenses.list(),
        db.categories.list(),
        db.people.list(),
        db.debts.list(),
        db.recurring.list(),
        db.getSettings(),
        db.getMeta(),
      ])
      return {
        app: APP_NAME,
        type: BACKUP_TYPE,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: { expenses, categories, people, debts, recurring, settings, meta: { nextSerial: meta?.nextSerial } },
      }
    },

    validate: validateBackup,

    /**
     * mode 'replace' wipes current data first; 'merge' only adds records that don't already exist.
     * Login credentials are never part of a backup and are never touched.
     */
    async importData(validated, mode = 'merge') {
      const { data } = validated
      if (mode === 'replace') {
        await Promise.all([
          db.expenses.replaceAll(data.expenses),
          db.categories.replaceAll(data.categories),
          db.people.replaceAll(data.people),
          db.debts.replaceAll(data.debts),
          db.recurring.replaceAll(data.recurring),
        ])
        if (data.settings) await db.setSettings({ ...((await db.getSettings()) || {}), ...data.settings })
        const maxSerial = Math.max(0, ...data.expenses.map((e) => e.serialNo || 0))
        await db.setMeta({ nextSerial: Math.max(maxSerial + 1, data.meta?.nextSerial || 1) })
        return { mode, added: validated.summary }
      }

      // MERGE — map imported category/person ids onto existing ones with the same name.
      const [curCats, curPeople, curExp, curDebts, curRec] = await Promise.all([db.categories.list(), db.people.list(), db.expenses.list(), db.debts.list(), db.recurring.list()])
      const catMap = new Map()
      const subMap = new Map()
      const newCats = []
      const updatedCats = new Map(curCats.map((c) => [c.id, { ...c, subcategories: [...(c.subcategories || [])] }]))
      for (const c of data.categories) {
        const existing = curCats.find((x) => x.id === c.id) || curCats.find((x) => nameKey(x.name) === nameKey(c.name))
        if (existing) {
          catMap.set(c.id, existing.id)
          const target = updatedCats.get(existing.id)
          for (const s of c.subcategories) {
            const es = target.subcategories.find((x) => x.id === s.id || nameKey(x.name) === nameKey(s.name))
            if (es) subMap.set(s.id, es.id)
            else {
              target.subcategories.push(s)
              subMap.set(s.id, s.id)
            }
          }
        } else {
          catMap.set(c.id, c.id)
          c.subcategories.forEach((s) => subMap.set(s.id, s.id))
          newCats.push({ ...c, order: curCats.length + newCats.length })
        }
      }
      const personMap = new Map()
      const newPeople = []
      for (const p of data.people) {
        const existing = curPeople.find((x) => x.id === p.id) || curPeople.find((x) => nameKey(x.name) === nameKey(p.name))
        if (existing) personMap.set(p.id, existing.id)
        else {
          personMap.set(p.id, p.id)
          newPeople.push(p)
        }
      }
      const mapPerson = (id) => (id === SELF_ID ? SELF_ID : personMap.get(id) || id)
      const expIds = new Set(curExp.map((e) => e.id))
      const usedSerials = new Set(curExp.map((e) => e.serialNo))
      const incoming = data.expenses.filter((e) => !expIds.has(e.id))
      const needSerial = incoming.filter((e) => !Number.isInteger(e.serialNo) || usedSerials.has(e.serialNo))
      const fresh = needSerial.length ? await db.allocateSerials(needSerial.length) : []
      let fi = 0
      const newExpenses = incoming.map((e) => ({
        ...e,
        serialNo: !Number.isInteger(e.serialNo) || usedSerials.has(e.serialNo) ? fresh[fi++] : e.serialNo,
        categoryId: catMap.get(e.categoryId),
        subcategoryId: e.subcategoryId ? subMap.get(e.subcategoryId) ?? null : null,
        people: e.people.map(mapPerson),
        shares: e.shares.map((s) => ({ ...s, personId: mapPerson(s.personId) })),
      }))
      const debtIds = new Set(curDebts.map((x) => x.id))
      const newDebts = data.debts.filter((x) => !debtIds.has(x.id)).map((x) => ({ ...x, personId: mapPerson(x.personId) }))
      const recIds = new Set(curRec.map((x) => x.id))
      const newRec = data.recurring.filter((x) => !recIds.has(x.id)).map((x) => ({ ...x, categoryId: catMap.get(x.categoryId), subcategoryId: x.subcategoryId ? subMap.get(x.subcategoryId) ?? null : null, people: x.people.map(mapPerson), active: false }))

      await db.categories.replaceAll([...updatedCats.values(), ...newCats])
      await db.people.replaceAll([...curPeople, ...newPeople])
      await db.expenses.replaceAll([...curExp, ...newExpenses])
      await db.debts.replaceAll([...curDebts, ...newDebts])
      await db.recurring.replaceAll([...curRec, ...newRec])
      const maxSerial = Math.max(0, ...curExp.map((e) => e.serialNo || 0), ...newExpenses.map((e) => e.serialNo || 0))
      const meta = await db.getMeta()
      if ((meta?.nextSerial || 1) <= maxSerial) await db.setMeta({ nextSerial: maxSerial + 1 })
      return {
        mode,
        added: { expenses: newExpenses.length, categories: newCats.length, people: newPeople.length, debts: newDebts.length, recurring: newRec.length },
        skipped: { expenses: data.expenses.length - newExpenses.length },
      }
    },

    /** Remove every record and settings, then re-create default categories. Login is kept. */
    async clearAll() {
      const auth = await db.getAuth()
      const session = await db.getSession()
      await db.adapter.clearAll()
      if (auth) await db.setAuth(auth)
      if (session) await db.setSession(session)
      await seed(db)
    },
  }
}
