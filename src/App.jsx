import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Skeleton } from './components/common/ui'
import { AppLayout } from './components/layout/AppLayout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider, useData } from './context/DataContext'
import { UIProvider } from './context/UIContext'
import LoginPage from './pages/LoginPage'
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

function DataGate({ children }) {
  const { loading, error } = useData()
  if (error)
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-bold text-ink">Could not load your data</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
        </div>
      </div>
    )
  if (loading)
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand/20 border-t-brand" aria-label="Loading" />
      </div>
    )
  return children
}

function AppRoutes() {
  const { session, checking } = useAuth()
  if (checking) return null
  if (!session) return <LoginPage />
  return (
    <DataGate>
      <UIProvider>
        <Suspense fallback={<div className="p-6"><PageFallback /></div>}>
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
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </UIProvider>
    </DataGate>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <DataProvider>
          <AppRoutes />
          <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 14 } }} />
        </DataProvider>
      </AuthProvider>
    </HashRouter>
  )
}
