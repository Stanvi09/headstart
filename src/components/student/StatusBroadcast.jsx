import { useState } from 'react'
import { Radio, CheckCircle2, Users, MessageCircle } from 'lucide-react'
import { WhatsAppAlert } from './HelpContacts'
import { Card, Button, cx, toneClass } from '../ui'
import { STATUS_TYPES, statusInfo } from '../../lib/alerts'
import { roleInfo } from '../../lib/roles'
import { timeAgo } from '../../lib/date'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function StatusBroadcast({ uid, alert, circle, privacy, onChanged }) {
  const toast = useToast()
  const { profile } = useAuth()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(null)
  const [wa, setWa] = useState(false)
  const active = alert?.is_active ? alert : null
  const audience = circle.filter((m) => privacy?.[m.role]?.live_alerts)

  const broadcast = async (type) => {
    setBusy(type)
    try { await api.broadcastStatus(profile, type, msg.trim()) } catch (e) { setBusy(null); return toast.error(api.friendly(e)) }
    setBusy(null)
    toast.success(audience.length ? `Broadcast to ${audience.length} people in your circle` : 'Status set. Add people to your care circle so they can see it.')
    setMsg(''); onChanged()
  }
  const clear = async () => {
    setBusy('clear')
    await api.clearStatus(uid)
    setBusy(null)
    toast.success('Marked as okay'); onChanged()
  }

  const info = active && statusInfo(active.status_type)
  return (
    <Card title="One-click status" icon={Radio} subtitle="Instantly updates your roommate, lab assistant & others you allow."
      action={<Button size="sm" icon={MessageCircle} className="!bg-[#25D366] !text-white" onClick={() => setWa(true)}>WhatsApp</Button>}>
      <WhatsAppAlert open={wa} onClose={() => setWa(false)} uid={uid} name={profile?.full_name?.split(' ')[0] || 'me'}
        status={active?.status_type || 'I need some help'} detail={active?.message || ''} />
      {active ? (
        <div className={cx('mb-4 rounded-xl p-3.5 fade-up', toneClass(info.tone))}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold"><info.icon size={17} /> {active.status_type}</span>
            <span className="text-xs opacity-80">{timeAgo(active.updated_at)}</span>
          </div>
          {active.message && <p className="mt-1 text-sm opacity-90">“{active.message}”</p>}
          <p className="mt-2 text-xs font-semibold">
            {active.ack_name ? `✓ ${active.ack_name} is on it (${timeAgo(active.ack_at)})` : 'Waiting for someone to respond…'}
          </p>
          <Button size="sm" variant="secondary" icon={CheckCircle2} className="mt-3" onClick={clear} loading={busy === 'clear'}>I'm okay now</Button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {STATUS_TYPES.slice(0, 6).map((s) => (
          <button key={s.type} onClick={() => broadcast(s.type)} disabled={!!busy}
            className={cx('flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[13px] font-semibold transition cursor-pointer disabled:opacity-60',
              active?.status_type === s.type ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink hover:border-brand/50 hover:bg-surface-2')}>
            <s.icon size={16} className="shrink-0 text-muted" /> {s.type}
          </button>
        ))}
      </div>
      <input value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={120} placeholder="Optional note, e.g. 'In room 214, lights off please'"
        className="mt-3 h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand" />
      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Users size={13} /> Visible to:
        {audience.length ? audience.map((m) => <span key={m.member_id} className="rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink">{m.full_name.split(' ')[0]} · {roleInfo(m.role).short}</span>)
          : <span>no one yet. Add people under Care circle.</span>}
      </p>
    </Card>
  )
}
