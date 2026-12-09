import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import { ScreenTimeProvider } from './context/ScreenTimeContext'
import { isConfigured } from './lib/firebase'
import { roleHome } from './lib/roles'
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
  professor: lazy(() => import('./pages/dashboards/ProfessorDashboard')),
  lab_assistant: lazy(() => import('./pages/dashboards/LabAssistantDashboard')),
  doctor: lazy(() => import('./pages/dashboards/DoctorDashboard')),
  roommate: lazy(() => import('./pages/dashboards/RoommateDashboard')),
  warden: lazy(() => import('./pages/dashboards/WardenDashboard')),
  parent: lazy(() => import('./pages/dashboards/ParentDashboard')),
  counselor: lazy(() => import('./pages/dashboards/CounselorDashboard')),
}

function RoleDashboard() {
  const { role, section = '' } = useParams()
  const { profile } = useAuth()
  // Each user can only open their own role's dashboard (data is also protected by RLS).
  if (role !== profile.role) return <Navigate to={roleHome(profile.role)} replace />
  if (section === 'campus' && role !== 'student') return <CampusHelp />
  if (section && role !== 'student') return <Navigate to={roleHome(role)} replace />
  const Dash = DASHBOARDS[role]
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dash key={profile.id} section={section} />
    </Suspense>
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
