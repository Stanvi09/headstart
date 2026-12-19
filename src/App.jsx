import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import { ScreenTimeProvider } from './context/ScreenTimeContext'
import { isConfigured } from './lib/firebase'
import { roleHome, isKnownRole } from './lib/roles'
import AppShell from './components/AppShell'
import ProtectedRoute from './components/ProtectedRoute'
import NotConfigured from './components/NotConfigured'
import { Spinner, DashboardSkeleton } from './components/ui'
import CampusHelp from './pages/CampusHelp'
import Login from './pages/Login'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'
import SetupDemo from './pages/SetupDemo'

const DASHBOARDS = {
  student: lazy(() => import('./pages/dashboards/StudentDashboard')),
  doctor: lazy(() => import('./pages/dashboards/DoctorDashboard')),
  professor: lazy(() => import('./pages/dashboards/ProfessorDashboard')),
  parent: lazy(() => import('./pages/dashboards/ParentDashboard')),
  friend: lazy(() => import('./pages/dashboards/ParentDashboard')),
}
// Sections each non-student portal has (students handle their own).
const SECTIONS = { doctor: ['patients', 'campus'], professor: ['campus'], parent: ['campus'], friend: ['campus'] }

function RoleDashboard() {
  const { role, section = '' } = useParams()
  const { profile, signOut } = useAuth()
  if (!isKnownRole(profile.role)) return <RetiredRole role={profile.role} onSignOut={signOut} />
  // Each user can only open their own role's dashboard (data is also protected by RLS).
  if (role !== profile.role) return <Navigate to={roleHome(profile.role)} replace />
  if (section === 'campus' && role !== 'student') return <CampusHelp />
  if (section && role !== 'student' && !SECTIONS[role]?.includes(section)) return <Navigate to={roleHome(role)} replace />
  const Dash = DASHBOARDS[role]
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dash key={profile.id} section={section} />
    </Suspense>
  )
}

function RetiredRole({ role, onSignOut }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6 text-center">
      <div className="max-w-md">
        <p className="font-display text-2xl font-semibold">This portal has been retired</p>
        <p className="mt-2 text-muted">HeadStart now has five portals: Student, Doctor, Professor, Parent and Friend. Your account was registered as “{role}”. Please register again with one of the five roles.</p>
        <button onClick={onSignOut} className="mt-5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink cursor-pointer">Sign out</button>
      </div>
    </div>
  )
}

function Home() {
  const { session, profile, ready } = useAuth()
  if (!ready) return <Spinner className="min-h-screen" />
  return <Navigate to={session && profile ? roleHome(profile.role) : '/login'} replace />
}

export default function App() {
  if (!isConfigured) return <ThemeProvider><NotConfigured /></ThemeProvider>
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <ScreenTimeProvider>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/setup-demo" element={<SetupDemo />} />
              <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
                <Route path="/dashboard/:role" element={<RoleDashboard />} />
                <Route path="/dashboard/:role/:section" element={<RoleDashboard />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ScreenTimeProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
