import { BarChart3, CalendarDays, CalendarRange, FileText, HandCoins, LayoutDashboard, PlusCircle, Receipt, Repeat, Settings, Sparkles, Tags, Users, CalendarClock, MessageSquareHeart } from 'lucide-react'

export const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/transactions', label: 'Transactions', icon: Receipt },
      { to: '/add', label: 'Add Expense', icon: PlusCircle },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/analytics', label: 'Analytics', icon: Sparkles },
      { to: '/summary', label: 'Summary & Downloads', icon: FileText },
    ],
  },
  {
    label: 'Reports',
    items: [
      { to: '/reports/weekly', label: 'Weekly Reports', icon: CalendarDays },
      { to: '/reports/monthly', label: 'Monthly Reports', icon: CalendarRange },
      { to: '/reports/yearly', label: 'Yearly Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/categories', label: 'Categories', icon: Tags },
      { to: '/people', label: 'People & Friends', icon: Users },
      { to: '/debts', label: 'Debts', icon: HandCoins },
      { to: '/recurring', label: 'Recurring', icon: Repeat },
      { to: '/feedback', label: 'Feedback', icon: MessageSquareHeart },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const TITLES = {
  '/': 'Dashboard',
  '/transactions': 'Transactions',
  '/add': 'Add Expense',
  '/analytics': 'Smart Insights',
  '/summary': 'Summary & Downloads',
  '/reports/weekly': 'Weekly Report',
  '/reports/monthly': 'Monthly Report',
  '/reports/yearly': 'Yearly Report',
  '/categories': 'Categories',
  '/people': 'People & Friends',
  '/debts': 'Debts',
  '/recurring': 'Recurring Expenses',
  '/settings': 'Settings',
  '/feedback': 'Feedback',
}

export const titleFor = (path) => (path.startsWith('/edit/') ? 'Edit Expense' : TITLES[path] ?? 'Kharcha')

/** Pages that use the global month selector in the top bar. */
export const MONTH_SELECTOR_PATHS = ['/', '/reports/monthly', '/reports/weekly']

export { CalendarClock }
