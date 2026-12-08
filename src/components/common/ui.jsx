import clsx from 'clsx'
import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, Loader2, Minus } from 'lucide-react'
import { Children, cloneElement, forwardRef, isValidElement, useId } from 'react'
import { formatINR, formatPercent } from '../../utils/currency'

export const cx = clsx

/* ---------- Button ---------- */
const btnVariants = {
  primary: 'bg-brand text-white hover:bg-brand-strong dark:text-[#04201d] shadow-sm',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'bg-danger text-white hover:opacity-90 dark:text-[#2a0b0b]',
  soft: 'bg-brand-soft text-brand-ink hover:brightness-95',
}
const btnSizes = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-11 px-5 text-sm gap-2', icon: 'h-9 w-9 justify-center', iconSm: 'h-8 w-8 justify-center' }

export const Button = forwardRef(function Button({ variant = 'primary', size = 'md', className, loading, icon: Icon, children, disabled, type = 'button', ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex shrink-0 items-center rounded-xl font-semibold transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        btnVariants[variant],
        btnSizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={size === 'sm' || size === 'iconSm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : null}
      {children}
    </button>
  )
})

/* ---------- Card ---------- */
export function Card({ className, children, as: As = 'div', ...props }) {
  return (
    <As className={cx('rounded-2xl border border-line bg-surface shadow-card', className)} {...props}>
      {children}
    </As>
  )
}

export function CardHeader({ title, subtitle, action, className, icon: Icon }) {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-bold tracking-tight text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="max-w-full shrink-0 overflow-x-auto">{action}</div>}
    </div>
  )
}

/* ---------- Form fields ---------- */
export function Field({ label, error, hint, children, className, htmlFor, required }) {
  // Link the label to its control automatically so screen readers announce it
  // and clicking the label focuses the input (only for a single, id-less control).
  const autoId = useId()
  // The first real form control in the field (not a layout wrapper) gets the label.
  const items = Children.toArray(children)
  const target = htmlFor || !label ? -1 : items.findIndex((c) => isValidElement(c) && !['div', 'span', 'p'].includes(c.type))
  const forId = target < 0 ? htmlFor : (items[target].props.id ?? autoId)
  const control = target < 0 || items[target].props.id !== undefined ? children : items.map((c, i) => (i === target ? cloneElement(c, { id: autoId }) : c))
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={forId} className="text-xs font-semibold text-ink-2">
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      {control}
      {error ? <p className="text-xs font-medium text-danger">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

const inputBase =
  'w-full rounded-xl border bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 transition focus:border-brand focus:ring-4 focus:ring-brand/15 focus:outline-none disabled:opacity-60'

export const Input = forwardRef(function Input({ className, invalid, ...props }, ref) {
  return <input ref={ref} className={cx(inputBase, 'h-10', invalid ? 'border-danger' : 'border-line', className)} {...props} />
})

export const Textarea = forwardRef(function Textarea({ className, invalid, ...props }, ref) {
  return <textarea ref={ref} className={cx(inputBase, 'min-h-[76px] py-2.5', invalid ? 'border-danger' : 'border-line', className)} {...props} />
})

export const Select = forwardRef(function Select({ className, invalid, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cx(inputBase, 'h-10 cursor-pointer appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9', invalid ? 'border-danger' : 'border-line', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...props}
    >
      {children}
    </select>
  )
})

/** Rupee amount input — keeps the raw string, parent converts with rupeesToPaise. */
export const AmountInput = forwardRef(function AmountInput({ className, invalid, large, ...props }, ref) {
  return (
    <div className="relative">
      <span className={cx('pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted', large ? 'text-xl' : 'text-sm')}>₹</span>
      <input
        ref={ref}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        className={cx(inputBase, 'tabular font-semibold', large ? 'h-14 pl-9 text-2xl' : 'h-10 pl-8', invalid ? 'border-danger' : 'border-line', className)}
        {...props}
      />
    </div>
  )
})

/* ---------- Segmented control ---------- */
export function Segmented({ options, value, onChange, size = 'md', className, ariaLabel }) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cx('no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-surface-2 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative flex flex-1 items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-8 px-2.5 text-xs sm:h-7' : 'h-9 px-3 text-xs sm:h-8 sm:text-[13px]',
              active ? (o.activeClass ?? 'text-ink') : 'text-muted hover:text-ink',
            )}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-surface shadow-card" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
            <span className="relative flex items-center gap-1.5">
              {Icon && <Icon className="h-3.5 w-3.5" />}
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Badges ---------- */
const tones = {
  neutral: 'bg-surface-2 text-ink-2',
  brand: 'bg-brand-soft text-brand-ink',
  owed: 'bg-owed-soft text-owed',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
}
export function Badge({ tone = 'neutral', className, children, icon: Icon }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', tones[tone], className)}>
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </span>
  )
}

export function ColorDot({ color, className }) {
  return <span className={cx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', className)} style={{ background: color }} />
}

/* ---------- Money & deltas ---------- */
export function Money({ paise, className, whole }) {
  return <span className={cx('tabular', className)}>{formatINR(paise, { whole })}</span>
}

/**
 * Spending delta — for expenses, up is "bad" (danger tone) and down is "good".
 * pct === null means there is no baseline to compare with.
 */
export function Delta({ pct, label, className, invert = false }) {
  if (pct === null || pct === undefined) return <span className={cx('text-xs text-muted', className)}>No data {label ?? 'to compare'}</span>
  const flat = Math.abs(pct) < 0.05
  const up = pct > 0
  const good = invert ? up : !up
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cx('inline-flex items-center gap-1 text-xs', className)}>
      <span
        className={cx(
          'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-bold tabular',
          flat ? 'bg-surface-2 text-muted' : good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
        )}
      >
        <Icon className="h-3 w-3" />
        {flat ? '0%' : formatPercent(Math.abs(pct)).replace('+', '')}
      </span>
      {label && <span className="text-muted">{label}</span>}
    </span>
  )
}

/* ---------- Stat card ---------- */
export function StatCard({ label, value, icon: Icon, delta, deltaLabel, hint, accent = 'brand', className, children, index = 0 }) {
  const accents = {
    brand: 'bg-brand-soft text-brand-ink',
    owed: 'bg-owed-soft text-owed',
    danger: 'bg-danger-soft text-danger',
    success: 'bg-success-soft text-success',
    neutral: 'bg-surface-2 text-ink-2',
  }
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <Card className={cx('group relative h-full overflow-hidden p-5 transition-shadow hover:shadow-pop', className)}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
          {Icon && (
            <span className={cx('grid h-8 w-8 place-items-center rounded-xl transition-transform group-hover:scale-105', accents[accent])}>
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <div className="mt-2 text-2xl font-extrabold tracking-tight text-ink tabular">{value}</div>
        <div className="mt-2 flex min-h-5 flex-wrap items-center gap-2">
          {delta !== undefined && <Delta pct={delta} label={deltaLabel} />}
          {hint && <span className="text-xs text-muted">{hint}</span>}
        </div>
        {children}
      </Card>
    </motion.div>
  )
}

/* ---------- Empty / loading ---------- */
export function EmptyState({ icon: Icon, title, description, action, className, compact }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-8' : 'px-6 py-14', className)}>
      {Icon && (
        <div className="relative mb-4">
          <div className="absolute inset-0 scale-150 rounded-full bg-brand/10 blur-xl" />
          <span className="relative grid h-12 w-12 place-items-center rounded-2xl border border-line bg-surface text-brand shadow-card">
            <Icon className="h-5 w-5" />
          </span>
        </div>
      )}
      <p className="text-sm font-bold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }) {
  return <div className={cx('animate-pulse rounded-xl bg-surface-2', className)} />
}

export function PageHeader({ title, description, actions, className }) {
  return (
    <div className={cx('mb-6 flex flex-col gap-3 max-sm:[.gap-6>&]:mb-0 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Horizontal bar list used for "top N" rankings. */
export function RankList({ rows, valueKey = 'total', emptyText = 'No data yet', renderMeta, onRowClick }) {
  if (!rows.length) return <p className="px-1 py-6 text-center text-sm text-muted">{emptyText}</p>
  const max = Math.max(...rows.map((r) => r[valueKey]), 1)
  return (
    <ol className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <li key={r.id ?? r.name}>
          <button type="button" disabled={!onRowClick} onClick={() => onRowClick?.(r)} className={cx('w-full text-left', onRowClick && 'cursor-pointer rounded-lg transition hover:opacity-80')}>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-4 text-xs font-bold text-muted tabular">{i + 1}</span>
                {r.color && <ColorDot color={r.color} />}
                <span className="truncate font-semibold text-ink">{r.name}</span>
                {renderMeta && <span className="truncate text-xs text-muted">{renderMeta(r)}</span>}
              </span>
              <span className="shrink-0 font-bold whitespace-nowrap text-ink tabular">{formatINR(r[valueKey])}</span>
            </div>
            <div className="mt-1.5 ml-6 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <motion.div
                className="h-full rounded-full"
                style={{ background: r.color || 'var(--brand)' }}
                initial={{ width: 0 }}
                animate={{ width: `${(r[valueKey] / max) * 100}%` }}
                transition={{ duration: 0.6, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </button>
        </li>
      ))}
    </ol>
  )
}

export function Toggle({ checked, onChange, label, description, id }) {
  const autoId = useId()
  const tid = id || autoId
  return (
    <label htmlFor={tid} className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
      <button
        id={tid}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-brand' : 'bg-line-strong')}
      >
        <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 32 }} className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow', checked ? 'right-0.5' : 'left-0.5')} />
      </button>
    </label>
  )
}
