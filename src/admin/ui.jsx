import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, cx, Skeleton } from '../components/common/ui'
import { ago, EVENT_LABEL, EVENT_TONE, fmtDateTime, ROLE_LABEL, ROLE_TONE, STATE_LABEL, STATE_TONE } from './format'

export function AdminHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, subtitle, action, children, className, bodyClass }) {
  return (
    <Card className={cx('flex min-w-0 flex-col', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-bold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cx('min-w-0 flex-1 p-4 sm:px-5', bodyClass)}>{children}</div>
    </Card>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <AlertTriangle className="h-6 w-6 text-danger" />
      <p className="text-sm text-ink">{error.message || 'Something went wrong.'}</p>
      {onRetry && error.code !== 'ADMIN_REAUTH' && (
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </Card>
  )
}

export function LoadingBlocks({ rows = 3, className }) {
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-2xl" />
      ))}
    </div>
  )
}

export function Avatar({ name, size = 'md' }) {
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-strong font-extrabold text-white dark:text-[#04201d]',
        size === 'lg' ? 'h-14 w-14 text-xl' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm',
      )}
    >
      {(name || '?').trim()[0]?.toUpperCase()}
    </span>
  )
}

export const RoleBadge = ({ role }) => (role && role !== 'user' ? <Badge tone={ROLE_TONE[role]}>{ROLE_LABEL[role]}</Badge> : null)
export const StateBadge = ({ state }) => <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state] || state}</Badge>

export function UserLink({ id, name, username, className }) {
  return (
    <Link to={`/admin-panel/users/${id}`} className={cx('group flex min-w-0 items-center gap-2.5', className)}>
      <Avatar name={name} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink group-hover:text-brand">{name}</span>
        <span className="block truncate text-xs text-muted">@{username}</span>
      </span>
    </Link>
  )
}

export function EventItem({ e, showUser = true }) {
  const metaText =
    e.type === 'role_changed' && e.meta
      ? ` (${ROLE_LABEL[e.meta.from] || e.meta.from} → ${ROLE_LABEL[e.meta.to] || e.meta.to})`
      : e.type === 'feedback_sent' && e.meta?.photos
        ? ` · ${e.meta.photos} photo${e.meta.photos === 1 ? '' : 's'}`
        : ''
  const tone = EVENT_TONE(e.type)
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', tone === 'danger' ? 'bg-danger' : tone === 'owed' ? 'bg-owed' : tone === 'success' ? 'bg-success' : 'bg-line-strong')}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink">
          {showUser && (
            <Link to={`/admin-panel/users/${e.userId}`} className="tap-link font-semibold hover:text-brand">
              {e.name}{' '}
            </Link>
          )}
          <span className={showUser ? 'text-ink-2' : 'font-medium'}>
            {showUser ? (EVENT_LABEL[e.type] || e.type).replace(/^./, (c) => c.toLowerCase()) : EVENT_LABEL[e.type] || e.type}
            {metaText}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-muted" title={fmtDateTime(e.at)}>
          {ago(e.at)}
          {e.device ? ` · ${e.device}` : ''}
        </p>
      </div>
    </li>
  )
}

/** Simple "n–m of total" + pager row. */
export function PagerRow({ page, pages, total, perPage, onPage, children }) {
  const from = total ? (page - 1) * perPage + 1 : 0
  const to = Math.min(total, page * perPage)
  return (
    <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-xs text-muted">
        {from}–{to} of {total.toLocaleString('en-IN')}
      </p>
      <div className="flex items-center gap-3">
        {children}
        {pages > 1 && <PagerButtons page={page} pages={pages} onPage={onPage} />}
      </div>
    </div>
  )
}

function PagerButtons({ page, pages, onPage }) {
  const items = []
  for (let p = 1; p <= pages; p += 1) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1) items.push(p)
    else if (items[items.length - 1] !== '…') items.push('…')
  }
  return (
    <nav className="flex items-center gap-1" aria-label="Pagination">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="h-9 rounded-lg px-2.5 text-xs font-semibold text-ink-2 hover:bg-surface-2 disabled:opacity-40"
        aria-label="Previous page"
      >
        Prev
      </button>
      <span className="px-2 text-xs font-semibold text-ink-2 tabular sm:hidden">
        {page} / {pages}
      </span>
      <span className="hidden items-center gap-1 sm:flex">
        {items.map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="px-1 text-xs text-muted">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              aria-current={p === page ? 'page' : undefined}
              className={cx('h-9 min-w-9 rounded-lg px-2 text-xs font-bold tabular', p === page ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-surface-2')}
            >
              {p}
            </button>
          ),
        )}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="h-9 rounded-lg px-2.5 text-xs font-semibold text-ink-2 hover:bg-surface-2 disabled:opacity-40"
        aria-label="Next page"
      >
        Next
      </button>
    </nav>
  )
}

export function KeyValue({ label, value, hint }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2/60 px-3 py-2.5">
      <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink tabular" title={typeof value === 'string' ? value : undefined}>
        {value}
      </dd>
      {hint && <dd className="truncate text-[11px] text-muted">{hint}</dd>}
    </div>
  )
}
