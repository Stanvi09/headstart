import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LogIn, MailWarning, CheckCircle2, Sparkles } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import { Button, Field, Input, PasswordInput } from '../components/ui'
import { supabase, DEMO_MODE } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { ROLES, roleHome } from '../lib/roles'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/demo'
import { isValidEmail, normalizeEmail } from '../lib/validation'

export default function Login() {
  const navigate = useNavigate()
  const { session, profile, ready, loadProfile } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [unverified, setUnverified] = useState(false)
  const [resent, setResent] = useState('')
  const [verifiedBanner] = useState(() => /type=signup|access_token|code=/.test(window.location.href))
  const [resetSent, setResetSent] = useState(false)

  useEffect(() => { document.title = 'Sign in · HeadStart' }, [])

  if (ready && session && profile) return <Navigate to={roleHome(profile.role)} replace />

  const submit = async (ev) => {
    ev.preventDefault()
    const e = {}
    if (!isValidEmail(email)) e.email = 'Please enter a valid email address.'
    if (!password) e.password = 'Please enter your password.'
    setErrors(e); setUnverified(false)
    if (Object.keys(e).length) return
    setLoading(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password })
    if (error) {
      setLoading(false)
      if (/not confirmed/i.test(error.message)) { setUnverified(true); return }
      setErrors({ form: /invalid login/i.test(error.message) ? 'Incorrect email or password. Remember: passwords are case-sensitive.' : error.message })
      return
    }
    const p = await loadProfile(data.user)
    setLoading(false)
    navigate(roleHome(p?.role || data.user.user_metadata?.role))
  }

  const resend = async () => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo: window.location.origin + '/login' } })
    setResent(error ? error.message : 'sent')
  }

  const forgot = async () => {
    if (!isValidEmail(email)) { setErrors({ email: 'Enter your email above first, then click "Forgot password?".' }); return }
    const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo: window.location.origin + '/reset-password' })
    if (error) setErrors({ form: error.message }); else setResetSent(true)
  }

  const fillDemo = (role) => { setEmail(DEMO_ACCOUNTS[role]); setPassword(DEMO_PASSWORD); setErrors({}) }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your HeadStart dashboard.">
      {verifiedBanner && (
        <div className="mb-5 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok fade-up">
          <CheckCircle2 size={18} /> Email verified. You can sign in now.
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email ID" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email"
            pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}" placeholder="you@college.edu.in" invalid={!!errors.email} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password}>
          <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" invalid={!!errors.password} />
        </Field>
        <div className="-mt-1 text-right">
          <button type="button" onClick={forgot} className="text-[13px] font-semibold text-brand hover:underline cursor-pointer">Forgot password?</button>
        </div>
        {resetSent && <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">Password reset link sent to {normalizeEmail(email)}.</p>}
        {unverified && (
          <div className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn fade-up" role="alert">
            <p className="flex items-center gap-2 font-semibold"><MailWarning size={17} /> Please verify your email first</p>
            <p className="mt-1">Open the verification link we sent to your inbox, then sign in again.</p>
            <button type="button" onClick={resend} disabled={resent === 'sent'} className="mt-2 font-semibold underline cursor-pointer">
              {resent === 'sent' ? 'Verification link re-sent ✓' : 'Resend verification link'}
            </button>
            {resent && resent !== 'sent' && <p className="mt-1">{resent}</p>}
          </div>
        )}
        {errors.form && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">{errors.form}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading} icon={LogIn}>Sign In</Button>
        <p className="text-center text-sm text-muted">
          New here? <Link to="/register" className="font-semibold text-brand hover:underline">Register an account</Link>
        </p>
      </form>

      {DEMO_MODE && (
        <div className="mt-8 rounded-2xl border border-dashed border-line p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} className="text-brand" /> Demo accounts</p>
          <p className="mt-0.5 text-xs text-muted">Click a role to fill its login (password <code>{DEMO_PASSWORD}</code>).</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <button key={r.value} type="button" onClick={() => fillDemo(r.value)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-muted hover:border-brand hover:text-brand cursor-pointer">
                <r.icon size={13} /> {r.label.split(' / ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  )
}
