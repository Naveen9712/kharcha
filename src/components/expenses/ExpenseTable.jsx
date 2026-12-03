import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Receipt, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { paymentLabel } from '../../constants'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { formatINR } from '../../utils/currency'
import { formatDisplayDate } from '../../utils/date'
import { formatSerial } from '../../utils/id'
import { ConfirmDialog } from '../common/Modal'
import { Pagination } from '../common/pickers'
import { Button, cx, EmptyState, Select } from '../common/ui'
import { CategoryTag, PeopleChips, PeopleNames, Serial, StatusBadges } from './ExpenseBits'

function SortHead({ label, field, sort, onSort, className }) {
  const active = sort?.field === field
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  if (!onSort) return <th className={cx('px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase', className)}>{label}</th>
  return (
    <th className={cx('px-3 py-2.5 text-[11px] font-bold tracking-wide text-muted uppercase', className)} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(field)} className={cx('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink', className?.includes('text-right') && 'flex-row-reverse')}>
        {label}
        <Icon className="h-3 w-3" />
      </button>
    </th>
  )
}

/**
 * Transaction table (desktop) / card list (mobile).
 * Pass `sort` + `onSort` for sortable headers; `paginate` to page internally.
 */
export function ExpenseTable({ rows, sort, onSort, paginate = true, pageSize: pageSizeProp, showActions = true, emptyTitle = 'No transactions', emptyDescription, emptyAction, resetKey }) {
  const { settings, actions } = useData()
  const { openDetail, openQuickAdd } = useUI()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(pageSizeProp || settings.pageSize || 25)
  const [toDelete, setToDelete] = useState(null)
  const pageCount = paginate ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1

  useEffect(() => setPage(1), [resetKey, pageSize])
  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])

  const visible = useMemo(() => (paginate ? rows.slice((page - 1) * pageSize, page * pageSize) : rows), [rows, page, pageSize, paginate])

  if (!rows.length) return <EmptyState icon={Receipt} title={emptyTitle} description={emptyDescription} action={emptyAction} />

  return (
    <div>
      {/* Desktop */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[860px] border-collapse">
          <thead className="border-b border-line bg-surface-2/60">
            <tr>
              <SortHead label="No." field="serial" sort={sort} onSort={onSort} className="w-[78px] pl-5 text-left" />
              <SortHead label="Date" field="date" sort={sort} onSort={onSort} className="w-[112px] text-left" />
              <th className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase">Description</th>
              <th className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase">People</th>
              <th className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase">Payment</th>
              <th className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase">Status</th>
              <SortHead label="Amount" field="amount" sort={sort} onSort={onSort} className="text-right" />
              {showActions && <th className="w-[84px] pr-5" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((e) => (
              <tr key={e.id} onClick={() => openDetail(e.id)} className="group cursor-pointer transition-colors hover:bg-surface-2/60">
                <td className="py-3 pr-3 pl-5">
                  <Serial n={e.serialNo} />
                </td>
                <td className="px-3 py-3 text-sm whitespace-nowrap text-ink-2 tabular">{formatDisplayDate(e.date, 'dd MMM yy')}</td>
                <td className="max-w-[280px] px-3 py-3">
                  <p className="truncate text-sm font-semibold text-ink">{e.description}</p>
                  <CategoryTag categoryId={e.categoryId} subcategoryId={e.subcategoryId} className="mt-0.5 max-w-full" />
                </td>
                <td className="px-3 py-3">
                  <PeopleChips ids={e.people} />
                </td>
                <td className="px-3 py-3 text-xs font-medium whitespace-nowrap text-ink-2">{paymentLabel(e.paymentMethod)}</td>
                <td className="px-3 py-3">
                  <StatusBadges expense={e} />
                </td>
                <td className="px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink tabular">{formatINR(e.amountPaise)}</td>
                {showActions && (
                  <td className="pr-5" onClick={(ev) => ev.stopPropagation()}>
                    <div className="flex justify-end gap-0.5 opacity-60 transition group-hover:opacity-100">
                      <Button variant="ghost" size="iconSm" icon={Pencil} onClick={() => openQuickAdd(e)} aria-label={`Edit ${formatSerial(e.serialNo)}`} />
                      <Button variant="ghost" size="iconSm" icon={Trash2} className="hover:text-danger" onClick={() => setToDelete(e)} aria-label={`Delete ${formatSerial(e.serialNo)}`} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <ul className="divide-y divide-line md:hidden">
        {visible.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => openDetail(e.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-surface-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Serial n={e.serialNo} />
                  <span className="text-[11px] text-muted">{formatDisplayDate(e.date, 'dd MMM yy')}</span>
                </div>
                <p className="mt-0.5 truncate text-sm font-semibold text-ink">{e.description}</p>
                <CategoryTag categoryId={e.categoryId} subcategoryId={e.subcategoryId} className="mt-0.5 max-w-full" />
                <PeopleNames ids={e.people} className="mt-0.5 block" />
                <StatusBadges expense={e} className="mt-1.5" />
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-ink tabular">{formatINR(e.amountPaise)}</p>
                <p className="mt-0.5 text-[11px] text-muted">{paymentLabel(e.paymentMethod)}</p>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {paginate && rows.length > 10 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-line px-4 py-3 sm:flex-row sm:px-5">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="tabular">
              {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, rows.length)} of {rows.length}
            </span>
            <Select value={pageSize} onChange={(ev) => setPageSize(Number(ev.target.value))} className="h-8 w-[88px] text-xs" aria-label="Rows per page">
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </Select>
          </div>
          <Pagination page={page} pageCount={pageCount} onPage={setPage} />
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this expense?"
        message={toDelete ? `${formatSerial(toDelete.serialNo)} · ${toDelete.description} · ${formatINR(toDelete.amountPaise)} will be permanently removed.` : ''}
        confirmLabel="Delete"
        onConfirm={() => actions.deleteExpense(toDelete.id)}
      />
    </div>
  )
}
