import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import { Button, Field, PasswordInput } from '../components/ui'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { roleHome } from '../lib/roles'

export default function ResetPassword() {
  const { session, profile } = useAuth()
  const navigate = useNavigate()
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('')
  const [err, setErr] = useState(''), [loading, setLoading] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (pw.length < 6) return setErr('Password must be at least 6 characters.')
    if (pw !== pw2) return setErr('Passwords do not match')
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setLoading(false)
    if (error) return setErr(error.message)
    navigate(roleHome(profile?.role))
  }
  return (
    <AuthLayout title="Set a new password" subtitle={session ? 'Choose a new case-sensitive password.' : 'Open this page from the reset link in your email.'}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New Password"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Enter Password Again"><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
        {err && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{err}</p>}
        <Button type="submit" size="lg" className="w-full" icon={KeyRound} loading={loading} disabled={!session}>Update password</Button>
      </form>
    </AuthLayout>
  )
}
