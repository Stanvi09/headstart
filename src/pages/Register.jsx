import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MailCheck, UserPlus, ArrowRight } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import { Button, Field, Input, PasswordInput, inputClass, cx } from '../components/ui'

const BAR = { danger: 'bg-danger', warn: 'bg-warn', ok: 'bg-ok' }
import { supabase } from '../lib/supabaseClient'
import { ROLES, roleHome } from '../lib/roles'
import { isValidEmail, normalizeEmail, passwordStrength } from '../lib/validation'

export default function Register() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', role: 'student', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState(null)
  const [resendState, setResendState] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const validate = () => {
    const e = {}
    if (!form.fullName.trim()) e.fullName = 'Please enter your full name.'
    if (!isValidEmail(form.email)) e.email = 'Please enter a valid email address.'
    if (form.password.length < 6) e.password = 'Password must be at least 6 characters.'
    // Strict, case-sensitive comparison: never lowercase or trim passwords
    if (form.password !== form.confirm) e.confirm = 'Passwords do not match'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (ev) => {
    ev.preventDefault()
    if (!validate()) return
    setLoading(true)
    const email = normalizeEmail(form.email)
    const { data, error } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        data: { full_name: form.fullName.trim(), role: form.role },
        emailRedirectTo: window.location.origin + '/login',
      },
    })
    setLoading(false)
    if (error) { setErrors({ form: error.message }); return }
    if (data.user && data.user.identities?.length === 0) {
      setErrors({ form: 'An account with this email already exists. Try signing in instead.' }); return
    }
    if (data.session) { navigate(roleHome(form.role)); return } // email confirmation disabled
    setSentTo(email)
  }

  const resend = async () => {
    setResendState('sending')
    const { error } = await supabase.auth.resend({ type: 'signup', email: sentTo, options: { emailRedirectTo: window.location.origin + '/login' } })
    setResendState(error ? error.message : 'sent')
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your inbox">
        <div className="rounded-2xl border border-line bg-surface p-6 fade-up">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-ok-soft text-ok"><MailCheck size={24} /></span>
          <p className="mt-4 text-lg font-semibold">Verification link sent!</p>
          <p className="mt-1 text-muted">Please check your email inbox and click the link to activate your account before signing in.</p>
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm font-medium">{sentTo}</p>
          <p className="mt-3 text-[13px] text-muted">Can't find it? Check spam or promotions.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => navigate('/login')} icon={ArrowRight}>Go to Sign In</Button>
            <Button variant="outline" onClick={resend} loading={resendState === 'sending'} disabled={resendState === 'sent'}>
              {resendState === 'sent' ? 'Sent again ✓' : 'Resend link'}
            </Button>
          </div>
          {resendState && !['sending', 'sent'].includes(resendState) && <p className="mt-2 text-sm text-danger">{resendState}</p>}
        </div>
      </AuthLayout>
    )
  }

  const strength = passwordStrength(form.password)
  return (
    <AuthLayout title="Create your account" subtitle="One account for students and every member of their care team.">
      <form onSubmit={submit} noValidate={false} className="space-y-4">
        <Field label="Full Name" htmlFor="fullName" error={errors.fullName}>
          <Input id="fullName" value={form.fullName} onChange={set('fullName')} required autoComplete="name" placeholder="e.g. Aarav Sharma" invalid={!!errors.fullName} />
        </Field>
        <Field label="Role / Designation" htmlFor="role">
          <select id="role" value={form.role} onChange={set('role')} className={cx(inputClass, 'cursor-pointer')}>
            {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </Field>
        <Field label="Email ID" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" value={form.email} onChange={set('email')} required autoComplete="email"
            pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}" placeholder="you@college.edu.in" invalid={!!errors.email} />
        </Field>
        <Field label="New Password" htmlFor="password" error={errors.password}>
          <PasswordInput id="password" value={form.password} onChange={set('password')} required minLength={6} autoComplete="new-password" invalid={!!errors.password} />
          {form.password && (
            <div className="flex items-center gap-2 pt-1">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i} className={cx('h-1.5 flex-1 rounded-full', i <= ['Too short', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'].indexOf(strength.label) ? BAR[strength.tone] : 'bg-surface-2')} />
                ))}
              </div>
              <span className="text-xs font-semibold text-muted">{strength.label} · case-sensitive</span>
            </div>
          )}
        </Field>
        <Field label="Enter Password Again" htmlFor="confirm" error={errors.confirm}>
          <PasswordInput id="confirm" value={form.confirm} onChange={set('confirm')} required minLength={6} autoComplete="new-password" invalid={!!errors.confirm} />
        </Field>
        {errors.form && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">{errors.form}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading} icon={UserPlus}>Create account</Button>
        <p className="text-center text-sm text-muted">
          Already have an account? <Link to="/login" className="font-semibold text-brand hover:underline">Sign In</Link>
        </p>
      </form>
    </AuthLayout>
  )
}
