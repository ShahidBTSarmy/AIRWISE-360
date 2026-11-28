import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Card } from '../components/Card'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { AppShell } from './AppShell'

const MethodologyPage = lazy(() =>
  import('../features/methodology/MethodologyPage').then((mod) => ({
    default: mod.MethodologyPage,
  })),
)

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="methodology"
            element={
              <Suspense
                fallback={
                  <Card>
                    <div className="skeleton" style={{ height: 140, width: '100%' }} />
                  </Card>
                }
              >
                <MethodologyPage />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
