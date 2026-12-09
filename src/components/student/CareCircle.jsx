import { useState } from 'react'
import { UserPlus, Users, X, Mail } from 'lucide-react'
import { Card, Button, Input, Avatar, EmptyState } from '../ui'
import { ROLES, roleInfo } from '../../lib/roles'
import { isValidEmail, normalizeEmail } from '../../lib/validation'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function CareCircle({ circle, onChanged }) {
  const toast = useToast()
  const { profile } = useAuth()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async (e) => {
    e.preventDefault()
    if (!isValidEmail(email)) return toast.error('Please enter a valid email address.')
    setBusy(true)
    let data
    try { data = await api.addCareMember(profile, normalizeEmail(email)) } catch (e) { setBusy(false); return toast.error(api.friendly(e)) }
    setBusy(false)
    toast.success(`${data.full_name} (${roleInfo(data.role).label}) added to your circle`)
    setEmail(''); onChanged()
  }
  const remove = async (m) => {
    try { await api.removeCareLink(m.link_id, profile); toast.info(`${m.full_name} removed. They no longer see anything.`); onChanged() }
    catch (e) { toast.error(api.friendly(e)) }
  }
  const missing = ROLES.filter((r) => r.value !== 'student' && r.value !== 'counselor' && !circle.some((m) => m.role === r.value))

  return (
    <Card title="Your care circle" icon={Users} subtitle="Only people you add here can see your data, and only what Privacy Controls allow.">
      <form onSubmit={add} className="flex gap-2">
        <div className="relative flex-1">
          <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their HeadStart email" className="pl-9" />
        </div>
        <Button type="submit" icon={UserPlus} loading={busy}>Add</Button>
      </form>
      <div className="mt-4 space-y-2">
        {circle.length === 0 && <EmptyState icon={Users} title="No one yet">Add your roommate, a professor, or the campus nurse. They need a HeadStart account first.</EmptyState>}
        {circle.map((m) => {
          const r = roleInfo(m.role)
          return (
            <div key={m.link_id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
              <Avatar name={m.full_name} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{m.full_name}</p>
                <p className="flex items-center gap-1 truncate text-xs text-muted"><r.icon size={12} /> {r.label} · {m.email}</p>
              </div>
              <button onClick={() => remove(m)} title="Remove from circle" aria-label={`Remove ${m.full_name}`}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger cursor-pointer"><X size={16} /></button>
            </div>
          )
        })}
      </div>
      {missing.length > 0 && circle.length > 0 && (
        <p className="mt-3 text-xs text-muted">Consider adding: {missing.map((r) => r.label.split(' / ')[0]).join(', ')}.</p>
      )}
    </Card>
  )
}
