import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Spinner } from './ui'

export default function ProtectedRoute({ children }) {
  const { session, profile, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Spinner label="Loading your dashboard…" className="min-h-screen" />
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!profile) return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div className="max-w-md">
        <p className="font-display text-2xl font-semibold">Profile not found</p>
        <p className="mt-2 text-muted">Your account exists but has no HeadStart profile yet. Make sure the database setup script has been run, then sign in again.</p>
      </div>
    </div>
  )
  return children
}
