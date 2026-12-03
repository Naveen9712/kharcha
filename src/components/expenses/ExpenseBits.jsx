import { CheckCircle2, CircleDashed, Repeat, Split } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { outstandingOnExpense } from '../../utils/calculations/split'
import { formatSerial } from '../../utils/id'
import { Badge, ColorDot, cx } from '../common/ui'

export function CategoryTag({ categoryId, subcategoryId, className }) {
  const { categoriesById } = useData()
  const c = categoriesById.get(categoryId)
  const sub = c?.subcategories?.find((s) => s.id === subcategoryId)
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-1.5 text-xs', className)}>
      <ColorDot color={c?.color ?? '#94a3b8'} />
      <span className="truncate font-semibold text-ink-2">{c?.name ?? 'Uncategorised'}</span>
      {sub && <span className="truncate text-muted">· {sub.name}</span>}
    </span>
  )
}

export function PeopleChips({ ids, max = 3 }) {
  const { peopleById } = useData()
  if (!ids?.length) return <span className="text-xs text-muted">—</span>
  const names = ids.map((id) => peopleById.get(id)?.name ?? 'Unknown')
  return (
    <span className="flex -space-x-1.5" title={names.join(', ')}>
      {names.slice(0, max).map((n, i) => (
        <span key={`${n}${i}`} className="grid h-6 w-6 place-items-center rounded-full border-2 border-surface bg-surface-2 text-[10px] font-bold text-ink-2">
          {n[0]?.toUpperCase()}
        </span>
      ))}
      {names.length > max && <span className="grid h-6 min-w-6 place-items-center rounded-full border-2 border-surface bg-ink px-1 text-[10px] font-bold text-canvas">+{names.length - max}</span>}
    </span>
  )
}

export function PeopleNames({ ids, className }) {
  const { peopleById } = useData()
  if (!ids?.length) return null
  return <span className={cx('truncate text-xs text-muted', className)}>with {ids.map((id) => peopleById.get(id)?.name ?? 'Unknown').join(', ')}</span>
}

export function StatusBadges({ expense, className }) {
  const split = expense.splitStatus === 'split'
  const settled = expense.settlementStatus === 'settled'
  const owed = outstandingOnExpense(expense)
  return (
    <span className={cx('flex flex-wrap items-center gap-1', className)}>
      <Badge tone={split ? 'brand' : 'neutral'} icon={split ? Split : undefined}>
        {split ? 'Split' : 'Not split'}
      </Badge>
      <Badge tone={settled ? 'success' : 'owed'} icon={settled ? CheckCircle2 : CircleDashed}>
        {settled ? 'Settled' : 'Not settled'}
      </Badge>
      {expense.recurringId && <Badge tone="neutral" icon={Repeat}>Recurring</Badge>}
      {owed > 0 && <span className="sr-only">Outstanding {owed / 100} rupees</span>}
    </span>
  )
}

export const Serial = ({ n, className }) => <span className={cx('font-mono text-[11px] font-semibold text-muted', className)}>{formatSerial(n)}</span>
