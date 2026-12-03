import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import AppShell from './components/AppShell'
import PwaUpdateBanner from './components/PwaUpdateBanner'
import ProtectedRoute from './components/ProtectedRoute'
import { ListSkeleton } from './components/ui/Skeleton'
import ChangePasswordPage from './pages/ChangePasswordPage'
import CustomerDetailPage from './pages/CustomerDetailPage'
import CustomersPage from './pages/CustomersPage'
import CustomersTablePage from './pages/CustomersTablePage'
import OwnersPage from './pages/OwnersPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import ActivityPage from './pages/ActivityPage'
import DataQualityPage from './pages/DataQualityPage'
import BackupPage from './pages/BackupPage'
import MorePage from './pages/MorePage'
import NewCustomerPage from './pages/NewCustomerPage'
import SettingsPage from './pages/SettingsPage'
import StatusPage from './pages/StatusPage'
import { AuthProvider } from './lib/auth'
import { BrandingProvider } from './lib/branding'
import { SettingsProvider } from './lib/settings'
import { DialogProvider } from './lib/dialog'
import { ThemeProvider } from './lib/theme'

const ExcelSyncPage = lazy(() => import('./pages/ExcelSyncPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const BrandingPage = lazy(() => import('./pages/BrandingPage'))
const StyleGuidePage = lazy(() => import('./v2/StyleGuidePage'))

function PageFallback() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <ListSkeleton rows={3} />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
        <BrandingProvider>
          <SettingsProvider>
            <DialogProvider>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/change-password"
                  element={
                    <ProtectedRoute allowPasswordChange>
                      <ChangePasswordPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/styleguide" element={<StyleGuidePage />} />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<HomePage />} />
                  <Route path="customers" element={<CustomersPage />} />
                  <Route path="customers/new" element={<NewCustomerPage />} />
                  <Route path="customers/:id" element={<CustomerDetailPage />} />
                  <Route path="owners" element={<OwnersPage />} />
                  <Route path="table" element={<CustomersTablePage />} />
                  <Route path="excel" element={<ExcelSyncPage />} />
                  <Route path="more" element={<MorePage />} />
                  <Route
                    path="settings"
                    element={
                      <ProtectedRoute adminOnly>
                        <SettingsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="activity"
                    element={
                      <ProtectedRoute adminOnly>
                        <ActivityPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="backup"
                    element={
                      <ProtectedRoute adminOnly>
                        <BackupPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="data-quality"
                    element={
                      <ProtectedRoute adminOnly>
                        <DataQualityPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="status" element={<StatusPage />} />
                  <Route
                    path="users"
                    element={
                      <ProtectedRoute adminOnly>
                        <UsersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="branding"
                    element={
                      <ProtectedRoute adminOnly>
                        <BrandingPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Suspense>
            <PwaUpdateBanner />
            </DialogProvider>
          </SettingsProvider>
        </BrandingProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
