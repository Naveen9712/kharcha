import { AnimatePresence, motion } from 'framer-motion'
import { LogOut, Menu, MessageSquareHeart, ShieldCheck, Moon, Plus, Sun, X, IndianRupee } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom'
import { APP_NAME, APP_TAGLINE } from '../../constants'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { MONTH_SELECTOR_PATHS, NAV_GROUPS, titleFor } from '../../routes/nav'
import { totalOutstanding } from '../../utils/calculations/aggregate'
import { formatINR } from '../../utils/currency'
import { MonthPicker } from '../common/pickers'
import { Button, cx, Skeleton } from '../common/ui'
import { ExpenseDetailModal, QuickAddModal } from '../expenses/ExpenseModals'
import { ReminderBanners } from './ReminderBanners'
import { MigrationBanner } from './MigrationBanner'
import { useReminders } from '../../context/ReminderContext'

/** Freezes the routed element for the lifetime of its wrapper so exiting pages don't re-render the next route. */
function FrozenOutlet() {
  const outlet = useOutlet()
  const [frozen] = useState(outlet)
  return frozen
}

function PageSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-strong text-white shadow-sm dark:text-[#04201d]">
        <IndianRupee className="h-[18px] w-[18px]" strokeWidth={2.5} />
      </span>
      <span>
        <span className="block text-[15px] leading-tight font-extrabold tracking-tight text-ink">{APP_NAME}</span>
        <span className="block text-[11px] leading-tight text-muted">{APP_TAGLINE}</span>
      </span>
    </Link>
  )
}

function NavList({ onNavigate }) {
  const { debts, expenses } = useData()
  const pendingDebts = debts.filter((d) => d.status === 'not_cleared').length
  const dueDebts = useReminders()?.reminders.debts
  const urgent = dueDebts?.items.length ?? 0
  return (
    <nav className="flex flex-col gap-5" aria-label="Main">
      {NAV_GROUPS.map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.12em] text-muted uppercase">{g.label}</p>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors',
                      isActive ? 'text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-brand-soft" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} />}
                      <item.icon className={cx('relative h-[18px] w-[18px]', isActive ? 'text-brand' : 'text-muted group-hover:text-ink-2')} />
                      <span className="relative flex-1">{item.label}</span>
                      {item.to === '/debts' && urgent > 0 && (
                        <span title={`${urgent} due or overdue`} className={cx('relative rounded-full px-1.5 text-[10px] font-bold text-white tabular', dueDebts.overdue ? 'bg-danger' : 'bg-owed')}>
                          {urgent}
                        </span>
                      )}
                      {item.to === '/debts' && !urgent && pendingDebts > 0 && <span className="relative rounded-full bg-owed-soft px-1.5 text-[10px] font-bold text-owed tabular">{pendingDebts}</span>}
                      {item.to === '/transactions' && expenses.length > 0 && <span className="relative text-[10px] font-bold text-muted tabular">{expenses.length}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function OwedCard() {
  const { analyticsExpenses } = useData()
  const owed = totalOutstanding(analyticsExpenses)
  if (!owed) return null
  return (
    <Link to="/people" className="mt-6 block rounded-2xl border border-line bg-owed-soft/60 p-3.5 transition hover:brightness-[0.98]">
      <p className="text-[11px] font-bold text-owed uppercase">Friends owe you</p>
      <p className="mt-0.5 text-lg font-extrabold text-ink tabular">{formatINR(owed)}</p>
      <p className="text-[11px] text-muted">from unsettled splits →</p>
    </Link>
  )
}

function ProfileMenu() {
  const { user, logout } = useAuth()
  const { settings } = useData()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const name = user?.name || settings.displayName || user?.username || 'You'
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-surface-2" aria-haspopup="menu" aria-expanded={open}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#ef4444] text-xs font-extrabold text-white">{name[0]?.toUpperCase()}</span>
        <span className="hidden text-left lg:block">
          <span className="block text-xs leading-tight font-bold text-ink">{name}</span>
          <span className="block text-[10px] leading-tight text-muted">@{user?.username}</span>
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
            role="menu"
          >
            <div className="px-3 py-2">
              <p className="text-sm font-bold text-ink">{name}</p>
              <p className="text-xs text-muted">@{user?.username} · data saved to your account</p>
            </div>
            <Link to="/settings" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm text-ink-2 hover:bg-surface-2 sm:py-2" role="menuitem">
              Settings
            </Link>
            <Link
              to={`/feedback${location.pathname !== '/feedback' ? `?from=${encodeURIComponent(location.pathname)}` : ''}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink-2 hover:bg-surface-2 sm:py-2"
              role="menuitem"
            >
              <MessageSquareHeart className="h-4 w-4" /> Send feedback
            </Link>
            {user?.isAdmin && (
              <Link
                to="/admin-panel"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-ink-2 hover:bg-surface-2 sm:py-2"
                role="menuitem"
              >
                <ShieldCheck className="h-4 w-4" /> Admin panel
              </Link>
            )}
            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-danger hover:bg-danger-soft sm:py-2"
              role="menuitem"
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AppLayout() {
  const location = useLocation()
  const { settings, actions } = useData()
  const { openQuickAdd, selectedMonth, setSelectedMonth, sidebarOpen, setSidebarOpen } = useUI()
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const showMonth = MONTH_SELECTOR_PATHS.includes(location.pathname)

  useEffect(() => {
    setSidebarOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname, setSidebarOpen])

  useEffect(() => {
    document.title = `${titleFor(location.pathname)} · ${APP_NAME}`
  }, [location.pathname])

  const toggleTheme = () => actions.updateSettings({ theme: dark ? 'light' : 'dark' })

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-4">
          <Logo />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pt-2 pb-6">
          <NavList />
          <OwedCard />
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-[#0b0e13]/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSidebarOpen(false)} />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              className="absolute inset-y-0 left-0 flex w-72 flex-col bg-surface shadow-pop"
            >
              <div className="flex h-16 items-center justify-between px-4">
                <Logo />
                <Button variant="ghost" size="iconSm" icon={X} onClick={() => setSidebarOpen(false)} aria-label="Close menu" />
              </div>
              <div className="flex-1 overflow-y-auto px-3 pb-6">
                <NavList onNavigate={() => setSidebarOpen(false)} />
                <OwedCard />
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="overflow-x-clip lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-lg">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
            <div className="lg:hidden">
              <Button variant="ghost" size="icon" icon={Menu} onClick={() => setSidebarOpen(true)} aria-label="Open menu" />
            </div>
            <h1 className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight text-ink sm:text-lg">{titleFor(location.pathname)}</h1>
            {showMonth && (
              <div className="hidden md:block">
                <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
              </div>
            )}
            <div className="hidden sm:block">
              <Button icon={Plus} onClick={() => openQuickAdd()} title="Quick add (N)">
                Quick add
              </Button>
            </div>
            <Button variant="ghost" size="icon" icon={dark ? Sun : Moon} onClick={toggleTheme} aria-label="Toggle theme" />
            <ProfileMenu />
          </div>
          {showMonth && (
            <div className="flex justify-center border-t border-line px-4 py-2 md:hidden">
              <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
            </div>
          )}
        </header>

        <ReminderBanners />

        <MigrationBanner />

        <main className="mx-auto max-w-[1400px] px-4 pt-6 pb-28 sm:px-6 lg:pb-12">
          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
              <Suspense fallback={<PageSkeleton />}>
                <FrozenOutlet />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile floating add (hidden on forms where it would cover the submit button) */}
      {!['/feedback', '/add'].includes(location.pathname) && !location.pathname.startsWith('/edit/') && (
        <motion.button
          whileTap={{ scale: 0.92 }}
          type="button"
          onClick={() => openQuickAdd()}
          style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          className="fixed right-5 z-30 grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white shadow-pop sm:hidden dark:text-[#04201d]"
          aria-label="Quick add expense"
        >
          <Plus className="h-6 w-6" />
        </motion.button>
      )}

      <QuickAddModal />
      <ExpenseDetailModal />
    </div>
  )
}
