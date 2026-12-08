import { lazy, Suspense, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Button, Skeleton } from './components/common/ui'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider, useData } from './context/DataContext'
import { UIProvider } from './context/UIContext'
import { ReminderProvider } from './context/ReminderContext'
import LoginPage from './pages/LoginPage'
import { ForcePasswordChange } from './pages/ForcePasswordChange'
const AdminApp = lazy(() => import('./admin/AdminApp'))
import DashboardPage from './pages/DashboardPage'

// Heavier pages load on demand.
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'))
const AddExpensePage = lazy(() => import('./pages/AddExpensePage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const SummaryPage = lazy(() => import('./pages/SummaryPage'))
const WeeklyReportPage = lazy(() => import('./pages/reports/WeeklyReportPage'))
const MonthlyReportPage = lazy(() => import('./pages/reports/MonthlyReportPage'))
const YearlyReportPage = lazy(() => import('./pages/reports/YearlyReportPage'))
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'))
const PeoplePage = lazy(() => import('./pages/PeoplePage'))
const DebtsPage = lazy(() => import('./pages/DebtsPage'))
const RecurringPage = lazy(() => import('./pages/RecurringPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'))

function PageFallback() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}

function FullScreen({ children }) {
  return <div className="grid min-h-dvh place-items-center p-6 text-center">{children}</div>
}

const Spinner = ({ label = 'Loading' }) => (
  <div className="flex flex-col items-center gap-3">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand/20 border-t-brand" aria-label={label} />
    <p className="text-sm text-muted">{label}…</p>
  </div>
)

function DataGate({ children }) {
  const { loading, error, actions } = useData()
  const { logout } = useAuth()
  const [retrying, setRetrying] = useState(false)
  if (error)
    return (
      <FullScreen>
        <div className="max-w-sm">
          <p className="text-lg font-bold text-ink">Could not load your data</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button
              icon={RefreshCw}
              loading={retrying}
              onClick={async () => {
                setRetrying(true)
                try {
                  await actions.reload()
                } catch {
                  /* error state stays */
                } finally {
                  setRetrying(false)
                }
              }}
            >
              Try again
            </Button>
            <Button variant="secondary" onClick={logout}>
              Log out
            </Button>
          </div>
        </div>
      </FullScreen>
    )
  if (loading)
    return (
      <FullScreen>
        <Spinner label="Loading your data" />
      </FullScreen>
    )
  return children
}

function AppRoutes() {
  const { session, checking, offline, refresh } = useAuth()
  const location = useLocation()
  // The admin panel has its own login, lock screen and layout.
  if (location.pathname === '/admin-panel' || location.pathname.startsWith('/admin-panel/'))
    return (
      <Suspense
        fallback={
          <FullScreen>
            <Spinner label="Opening admin panel" />
          </FullScreen>
        }
      >
        <AdminApp />
      </Suspense>
    )
  if (checking)
    return (
      <FullScreen>
        <Spinner label="Connecting" />
      </FullScreen>
    )
  if (offline && !session)
    return (
      <FullScreen>
        <div className="max-w-sm">
          <p className="text-lg font-bold text-ink">Can't reach Kharcha right now</p>
          <p className="mt-1 text-sm text-muted">{offline}</p>
          <Button icon={RefreshCw} className="mt-5" onClick={refresh}>
            Try again
          </Button>
        </div>
      </FullScreen>
    )
  if (!session) return <LoginPage />
  if (session.user.mustChangePassword) return <ForcePasswordChange />
  return (
    // Keyed by account: switching users always starts from a clean state.
    <DataProvider key={session.user.username}>
      <DataGate>
        <UIProvider>
          <ReminderProvider>
            <Suspense
              fallback={
                <div className="p-6">
                  <PageFallback />
                </div>
              }
            >
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="transactions" element={<TransactionsPage />} />
                  <Route path="add" element={<AddExpensePage />} />
                  <Route path="edit/:id" element={<AddExpensePage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="summary" element={<SummaryPage />} />
                  <Route path="reports/weekly" element={<WeeklyReportPage />} />
                  <Route path="reports/monthly" element={<MonthlyReportPage />} />
                  <Route path="reports/yearly" element={<YearlyReportPage />} />
                  <Route path="categories" element={<CategoriesPage />} />
                  <Route path="people" element={<PeoplePage />} />
                  <Route path="debts" element={<DebtsPage />} />
                  <Route path="recurring" element={<RecurringPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="feedback" element={<FeedbackPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Suspense>
          </ReminderProvider>
        </UIProvider>
      </DataGate>
    </DataProvider>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 14 } }} />
      </AuthProvider>
    </HashRouter>
  )
}
