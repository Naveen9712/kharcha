import { AnimatePresence, motion } from 'framer-motion'
import { AlarmClock, HandCoins, Plus, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useReminders } from '../../context/ReminderContext'
import { useUI } from '../../context/UIContext'
import { Button, cx } from '../common/ui'

/** In-app reminder cards shown under the top bar on every page (hidden on Settings). */
export function ReminderBanners() {
  const { reminders, dismiss } = useReminders()
  const { openQuickAdd } = useUI()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (pathname === '/settings') return null

  const eod = reminders.endOfDay && !reminders.endOfDay.dismissed ? reminders.endOfDay : null
  const debts = reminders.debts && !reminders.debts.dismissed ? reminders.debts : null
  if (!eod && !debts) return null

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 pt-4 sm:px-6" role="region" aria-label="Reminders">
      <AnimatePresence initial={false}>
        {eod && (
          <motion.div key="eod" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="flex flex-col gap-3 rounded-2xl border border-brand/25 bg-brand-soft/70 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-white sm:h-10 sm:w-10 dark:text-[#04201d]">
                  <AlarmClock className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">{eod.title}</p>
                  <p className="text-xs text-ink-2">
                    {eod.body}{' '}
                    <Link to="/settings#reminders" className="font-semibold text-brand underline-offset-2 hover:underline">
                      Change time
                    </Link>
                  </p>
                </div>
              </div>
              <div className="flex gap-2 pl-12 sm:pl-0">
                <Button size="sm" icon={Plus} onClick={() => openQuickAdd()}>
                  Add expense
                </Button>
                <Button size="sm" variant="ghost" icon={X} onClick={() => dismiss('endOfDay')}>
                  Not today
                </Button>
              </div>
            </div>
          </motion.div>
        )}
        {debts && (
          <motion.div key="debts" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className={cx('flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center', debts.overdue ? 'border-danger/30 bg-danger-soft/60' : 'border-owed/30 bg-owed-soft/70')}>
              <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <span
                  className={cx(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-10 sm:w-10',
                    debts.overdue ? 'bg-danger text-white dark:text-[#2a0b0b]' : 'bg-owed text-white dark:text-[#2d2410]',
                  )}
                >
                  <HandCoins className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">
                    {debts.title} <span className={cx('font-semibold', debts.overdue ? 'text-danger' : 'text-owed')}>· {debts.summary}</span>
                  </p>
                  <ul className="mt-0.5 flex flex-col text-xs text-ink-2">
                    {debts.items.slice(0, 3).map((i) => (
                      <li key={i.debt.id} className="sm:truncate">
                        {i.line}
                      </li>
                    ))}
                    {debts.items.length > 3 && <li className="text-muted">+{debts.items.length - 3} more</li>}
                  </ul>
                </div>
              </div>
              <div className="flex gap-2 pl-12 sm:pl-0">
                <Button size="sm" variant={debts.overdue ? 'danger' : 'primary'} onClick={() => navigate('/debts?status=due')}>
                  View debts
                </Button>
                <Button size="sm" variant="ghost" icon={X} onClick={() => dismiss('debts')}>
                  Hide today
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
