import { Link } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'

// Firebase shows its own secure "choose a new password" page from the reset email,
// then sends the user back to /login. This route just explains that.
export default function ResetPassword() {
  return (
    <AuthLayout title="Reset your password" subtitle="Use “Forgot password?” on the Sign In page. We’ll email you a secure link to choose a new password.">
      <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink"><KeyRound size={16} /> Go to Sign In</Link>
    </AuthLayout>
  )
}
