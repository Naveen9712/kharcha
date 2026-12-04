import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { getServices } from '../services'
import { DEFAULT_SETTINGS } from '../services/settingsService'
import { pastOnly } from '../utils/calculations/aggregate'
import { todayISO } from '../utils/date'
import { cacheTheme } from '../services/storage/uiPrefs'

const DataContext = createContext(null)
const ALL = ['expenses', 'categories', 'people', 'debts', 'recurring', 'settings']

/**
 * Single source of app state. Components read from here and call the actions;
 * actions go through the service layer, then the affected slices are reloaded,
 * so every derived analytic recalculates automatically.
 */
export function DataProvider({ children }) {
  const services = getServices()
  const [state, setState] = useState({ loading: true, error: null, expenses: [], categories: [], people: [], debts: [], recurring: [], settings: DEFAULT_SETTINGS })
  const [today, setToday] = useState(todayISO())
  const todayRef = useRef(today)

  const reload = useCallback(
    async (keys = ALL) => {
      // Full reload from the API = one bootstrap call (it also generates due recurring expenses).
      if (services.bootstrap && keys.length >= ALL.length) {
        const b = await services.bootstrap()
        setState((s) => ({ ...s, expenses: b.expenses, categories: b.categories, people: b.people, debts: b.debts, recurring: b.recurring, settings: b.settings, loading: false, error: null }))
        return b
      }
      const loaders = {
        expenses: () => services.expenses.list(),
        categories: () => services.categories.list(),
        people: () => services.people.list(),
        debts: () => services.debts.list(),
        recurring: () => services.recurring.list(),
        settings: () => services.settings.get(),
      }
      const entries = await Promise.all(keys.map(async (k) => [k, await loaders[k]()]))
      setState((s) => ({ ...s, ...Object.fromEntries(entries), loading: false }))
    },
    [services],
  )

  const runRecurring = useCallback(
    async (day) => {
      const created = await services.recurring.processDue(day)
      if (created) toast.success(`${created} recurring expense${created === 1 ? '' : 's'} added`, { description: 'Generated from your recurring schedules.' })
      return created
    },
    [services],
  )

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await services.init()
        if (services.bootstrap) {
          const b = await reload()
          const n = b?.meta?.generatedRecurring
          if (n) toast.success(`${n} recurring expense${n === 1 ? '' : 's'} added`, { description: 'Generated from your recurring schedules.' })
        } else {
          await runRecurring(todayISO())
          if (alive) await reload()
        }
        if (!services.persistent) toast.warning('Browser storage is unavailable — data will not be saved after you close this tab.')
      } catch (err) {
        console.error(err)
        if (alive) setState((s) => ({ ...s, loading: false, error: err.message || 'Could not load data.' }))
      }
    })()
    return () => {
      alive = false
    }
  }, [services, reload, runRecurring])

  // Day rollover: keep "today" fresh and generate any newly due recurring expenses.
  useEffect(() => {
    const tick = async () => {
      const t = todayISO()
      if (t !== todayRef.current) {
        todayRef.current = t
        setToday(t)
        if (await runRecurring(t)) reload(['expenses', 'recurring'])
      }
    }
    const id = setInterval(tick, 60_000)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [reload, runRecurring])

  // Theme
  useEffect(() => {
    const apply = () => {
      const t = state.settings.theme
      const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      cacheTheme(t)
      document.documentElement.classList.toggle('dark', dark)
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [state.settings.theme])

  /** Wrap a service call: run → reload slices → toast. Re-throws so forms can show field errors. */
  const act = useCallback(
    async (fn, keys, success) => {
      try {
        const result = await fn()
        await reload(keys)
        if (success) toast.success(typeof success === 'function' ? success(result) : success)
        return result
      } catch (err) {
        if (err?.name !== 'ValidationError' && err?.name !== 'InUseError') toast.error(err?.message || 'Something went wrong.')
        throw err
      }
    },
    [reload],
  )

  const actions = useMemo(() => {
    const s = services
    const E = ['expenses', 'people']
    return {
      reload,
      createExpense: (input) => act(() => s.expenses.create(input), E, (e) => `Expense #${String(e.serialNo).padStart(4, '0')} saved`),
      updateExpense: (id, input) => act(() => s.expenses.update(id, input), E, 'Expense updated'),
      deleteExpense: (id) => act(() => s.expenses.remove(id), ['expenses'], 'Expense deleted'),
      deleteExpenses: (ids) => act(() => s.expenses.removeMany(ids), ['expenses'], `${ids.length} expenses deleted`),
      setSettlement: (id, status) => act(() => s.expenses.setSettlement(id, status), ['expenses'], status === 'settled' ? 'Marked as settled' : 'Marked as not settled'),
      toggleShareSettled: (id, personId) => act(() => s.expenses.toggleShareSettled(id, personId), ['expenses']),
      settleAllWithPerson: (personId) => act(() => s.expenses.settleAllWithPerson(personId), ['expenses'], (n) => `${n} expense${n === 1 ? '' : 's'} settled`),

      createCategory: (data) => act(() => s.categories.create(data), ['categories'], 'Category added'),
      updateCategory: (id, data) => act(() => s.categories.update(id, data), ['categories'], 'Category updated'),
      deleteCategory: (id, opts) => act(() => s.categories.remove(id, opts), ['categories', 'expenses', 'recurring'], 'Category deleted'),
      categoryUsage: (id) => s.categories.usage(id),
      addSubcategory: (catId, name) => act(() => s.categories.addSubcategory(catId, name), ['categories'], (sub) => `Subcategory “${sub.name}” added`),
      renameSubcategory: (catId, subId, name) => act(() => s.categories.renameSubcategory(catId, subId, name), ['categories'], 'Subcategory renamed'),
      deleteSubcategory: (catId, subId) => act(() => s.categories.removeSubcategory(catId, subId), ['categories', 'expenses', 'recurring'], 'Subcategory removed'),

      createPerson: (data) => act(() => s.people.create(data), ['people'], 'Person added'),
      updatePerson: (id, data) => act(() => s.people.update(id, data), ['people'], 'Person updated'),
      deletePerson: (id) => act(() => s.people.remove(id), ['people'], 'Person removed'),

      createDebt: (data) => act(() => s.debts.create(data), ['debts', 'people'], 'Debt recorded'),
      updateDebt: (id, data) => act(() => s.debts.update(id, data), ['debts', 'people'], 'Debt updated'),
      setDebtStatus: (id, status) => act(() => s.debts.setStatus(id, status), ['debts'], status === 'cleared' ? 'Marked as cleared' : 'Marked as not cleared'),
      deleteDebt: (id) => act(() => s.debts.remove(id), ['debts'], 'Debt deleted'),

      createRecurring: async (data) => {
        const r = await act(() => s.recurring.create(data), ['recurring', 'people'], 'Recurring expense created')
        if (await runRecurring(todayISO())) await reload(['expenses', 'recurring'])
        return r
      },
      updateRecurring: async (id, data) => {
        const r = await act(() => s.recurring.update(id, data), ['recurring', 'people'], 'Recurring expense updated')
        if (await runRecurring(todayISO())) await reload(['expenses', 'recurring'])
        return r
      },
      setRecurringActive: async (id, active) => {
        const r = await act(() => s.recurring.setActive(id, active), ['recurring'], active ? 'Resumed' : 'Paused')
        if (active && (await runRecurring(todayISO()))) await reload(['expenses', 'recurring'])
        return r
      },
      deleteRecurring: (id) => act(() => s.recurring.remove(id), ['recurring'], 'Recurring expense deleted'),

      updateSettings: (patch) => act(() => s.settings.update(patch), ['settings']),
      exportBackup: () => s.backup.exportData(),
      validateBackup: (json) => s.backup.validate(json),
      importBackup: async (validated, mode) => {
        const res = await act(() => s.backup.importData(validated, mode), ALL, 'Backup imported')
        if (await runRecurring(todayISO())) await reload(['expenses', 'recurring'])
        return res
      },
      clearAllData: () => act(() => s.backup.clearAll(), ALL, 'All data cleared'),
      loadSampleData: async () => {
        await act(() => s.loadSampleData(), ALL, (n) => `Loaded ${n} sample expenses`)
        if (await runRecurring(todayISO())) await reload(['expenses', 'recurring'])
      },
      storageInfo: () => s.storageInfo(),
    }
  }, [services, act, reload, runRecurring])

  const derived = useMemo(() => {
    const categoriesById = new Map(state.categories.map((c) => [c.id, c]))
    const peopleById = new Map(state.people.map((p) => [p.id, p]))
    return {
      categoriesById,
      peopleById,
      ctx: { categoriesById, peopleById },
      // Analytics never count future-dated records as past spending.
      analyticsExpenses: pastOnly(state.expenses, today),
    }
  }, [state.categories, state.people, state.expenses, today])

  const value = useMemo(() => ({ ...state, ...derived, today, actions, services }), [state, derived, today, actions, services])
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
