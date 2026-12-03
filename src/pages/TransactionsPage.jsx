import { AnimatePresence, motion } from 'framer-motion'
import { Filter, Plus, RotateCcw, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExportMenu } from '../components/common/ExportMenu'
import { Button, Card, cx, Field, Input, PageHeader, Select } from '../components/common/ui'
import { ExpenseTable } from '../components/expenses/ExpenseTable'
import { PAYMENT_METHODS } from '../constants'
import { useData } from '../context/DataContext'
import { useUI } from '../context/UIContext'
import { transactionsDocument } from '../services/reportService'
import { totalOutstanding } from '../utils/calculations/aggregate'
import { formatINR } from '../utils/currency'

const EMPTY = { q: '', from: '', to: '', category: '', subcategory: '', person: '', payment: '', split: '', settlement: '' }
const FILTER_KEYS = Object.keys(EMPTY)

export default function TransactionsPage() {
  const { expenses, categories, people, ctx, peopleById, categoriesById } = useData()
  const { openQuickAdd } = useUI()
  const [params, setParams] = useSearchParams()
  const [showFilters, setShowFilters] = useState(() => FILTER_KEYS.some((k) => k !== 'q' && params.get(k)))
  const [sort, setSort] = useState({ field: 'date', dir: 'desc' })

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? '']))
  const setFilter = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if ('category' in patch) next.delete('subcategory')
    setParams(next, { replace: true })
  }
  const activeCount = FILTER_KEYS.filter((k) => k !== 'q' && filters[k]).length

  const rows = useMemo(() => {
    const q = filters.q.trim().toLowerCase()
    const out = expenses.filter((e) => {
      if (filters.from && e.date < filters.from) return false
      if (filters.to && e.date > filters.to) return false
      if (filters.category && e.categoryId !== filters.category) return false
      if (filters.subcategory && e.subcategoryId !== filters.subcategory) return false
      if (filters.person && !e.people.includes(filters.person)) return false
      if (filters.payment && e.paymentMethod !== filters.payment) return false
      if (filters.split && e.splitStatus !== filters.split) return false
      if (filters.settlement && e.settlementStatus !== filters.settlement) return false
      if (q) {
        const hay = [e.description, e.notes, `#${String(e.serialNo).padStart(4, '0')}`, ...e.people.map((id) => peopleById.get(id)?.name ?? ''), categoriesById.get(e.categoryId)?.name ?? ''].join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    const dir = sort.dir === 'asc' ? 1 : -1
    out.sort((a, b) => {
      if (sort.field === 'amount') return (a.amountPaise - b.amountPaise) * dir || (b.serialNo - a.serialNo)
      if (sort.field === 'serial') return (a.serialNo - b.serialNo) * dir
      return (a.date < b.date ? -1 : a.date > b.date ? 1 : a.serialNo - b.serialNo) * dir
    })
    return out
  }, [expenses, filters.q, filters.from, filters.to, filters.category, filters.subcategory, filters.person, filters.payment, filters.split, filters.settlement, sort, peopleById, categoriesById]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = rows.reduce((a, e) => a + e.amountPaise, 0)
  const owed = totalOutstanding(rows)
  const onSort = (field) => setSort((s) => (s.field === field ? { field, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'desc' }))
  const selectedCat = categories.find((c) => c.id === filters.category)
  const isFiltered = activeCount > 0 || !!filters.q

  const describeFilters = () =>
    [
      filters.from || filters.to ? `${filters.from || 'start'} → ${filters.to || 'today'}` : null,
      selectedCat?.name,
      filters.person && peopleById.get(filters.person)?.name,
      filters.payment && PAYMENT_METHODS.find((p) => p.id === filters.payment)?.label,
      filters.q && `“${filters.q}”`,
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <div>
      <PageHeader
        title="Transaction history"
        description="Every expense you've recorded, searchable and filterable. Click a row for full details."
        actions={
          <>
            <ExportMenu label={isFiltered ? 'Export filtered' : 'Export all'} disabled={!rows.length} getDocument={() => transactionsDocument(rows, ctx, { title: isFiltered ? 'Filtered transactions' : 'All transactions', subtitle: isFiltered ? describeFilters() : undefined, filename: isFiltered ? 'Kharcha-transactions-filtered' : 'Kharcha-transactions-all' })} />
            <Button icon={Plus} onClick={() => openQuickAdd()}>
              Add
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={filters.q} onChange={(e) => setFilter({ q: e.target.value })} placeholder="Search description, person, notes or #serial…" className="pl-10" aria-label="Search transactions" />
            {filters.q && (
              <button type="button" onClick={() => setFilter({ q: '' })} className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant={showFilters || activeCount ? 'soft' : 'secondary'} icon={Filter} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              Filters{activeCount ? ` (${activeCount})` : ''}
            </Button>
            {isFiltered && (
              <Button variant="ghost" icon={RotateCcw} onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Reset
              </Button>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-line bg-surface-2/40">
              <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4 xl:grid-cols-8">
                <Field label="From">
                  <Input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter({ from: e.target.value })} />
                </Field>
                <Field label="To">
                  <Input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter({ to: e.target.value })} />
                </Field>
                <Field label="Category">
                  <Select value={filters.category} onChange={(e) => setFilter({ category: e.target.value })}>
                    <option value="">All</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Subcategory">
                  <Select value={filters.subcategory} onChange={(e) => setFilter({ subcategory: e.target.value })} disabled={!selectedCat?.subcategories?.length}>
                    <option value="">All</option>
                    {(selectedCat?.subcategories || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Person">
                  <Select value={filters.person} onChange={(e) => setFilter({ person: e.target.value })}>
                    <option value="">Anyone</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Payment">
                  <Select value={filters.payment} onChange={(e) => setFilter({ payment: e.target.value })}>
                    <option value="">All</option>
                    {PAYMENT_METHODS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Split">
                  <Select value={filters.split} onChange={(e) => setFilter({ split: e.target.value })}>
                    <option value="">All</option>
                    <option value="split">Split</option>
                    <option value="not_split">Not split</option>
                  </Select>
                </Field>
                <Field label="Settlement">
                  <Select value={filters.settlement} onChange={(e) => setFilter({ settlement: e.target.value })}>
                    <option value="">All</option>
                    <option value="settled">Settled</option>
                    <option value="not_settled">Not settled</option>
                  </Select>
                </Field>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-sm sm:px-5">
          <span className="text-muted">
            <b className="text-ink tabular">{rows.length.toLocaleString('en-IN')}</b> {rows.length === 1 ? 'transaction' : 'transactions'}
            {isFiltered && <span> of {expenses.length.toLocaleString('en-IN')}</span>}
          </span>
          <span className="text-muted">
            Total <b className="text-ink tabular">{formatINR(total)}</b>
          </span>
          {owed > 0 && (
            <span className={cx('text-muted')}>
              Pending from others <b className="text-owed tabular">{formatINR(owed)}</b>
            </span>
          )}
        </div>

        <ExpenseTable
          rows={rows}
          sort={sort}
          onSort={onSort}
          resetKey={JSON.stringify(filters) + sort.field + sort.dir}
          emptyTitle={expenses.length ? 'No matching transactions' : 'No transactions yet'}
          emptyDescription={expenses.length ? 'Try removing a filter or changing the search.' : 'Add your first expense to start building your history.'}
          emptyAction={
            expenses.length ? (
              <Button variant="secondary" icon={RotateCcw} onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear filters
              </Button>
            ) : (
              <Button icon={Plus} onClick={() => openQuickAdd()}>
                Add expense
              </Button>
            )
          }
        />
      </Card>
    </div>
  )
}
