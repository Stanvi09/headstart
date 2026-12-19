import { useEffect, useState } from 'react'
import { Send, Activity, TrendingDown, TrendingUp, Minus, CheckCheck, Check } from 'lucide-react'
import { Card, Button, Slider, Tabs, Badge, inputClass, cx } from '../ui'
import { symptomLabel } from '../cases'
import { SYMPTOMS } from '../../lib/alerts'
import { timeAgo } from '../../lib/date'
import * as api from '../../lib/api'
import { useToast } from '../../context/ToastContext'

export const TRENDS = [
  { value: 'better', label: 'Better', icon: TrendingDown, tone: 'ok' },
  { value: 'same', label: 'Same', icon: Minus, tone: 'neutral' },
  { value: 'worse', label: 'Worse', icon: TrendingUp, tone: 'danger' },
]
export const trendInfo = (v) => TRENDS.find((t) => t.value === v) || TRENDS[1]
const painTone = (p) => (p >= 7 ? 'danger' : p >= 4 ? 'warn' : 'ok')

/** One sent update, as the patient or doctor sees it. */
export function UpdateRow({ u, showName, showSeen }) {
  const t = trendInfo(u.trend)
  return (
    <li className="rounded-xl bg-surface-2/70 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {showName && <b>{u.student_name}</b>}
        <Badge tone={painTone(u.pain_level)}>Pain {u.pain_level}/10</Badge>
        <Badge tone={t.tone} icon={t.icon}>{t.label}</Badge>
        <span className="text-xs text-muted">{timeAgo(u.created_at)}</span>
        {showSeen && (
          <span className={cx('ml-auto inline-flex items-center gap-1 text-xs', u.seen_at ? 'text-ok' : 'text-muted')}>
            {u.seen_at ? <><CheckCheck size={13} /> Seen {timeAgo(u.seen_at)}</> : <><Check size={13} /> Sent</>}
          </span>
        )}
      </div>
      {u.symptoms?.length > 0 && <p className="mt-1 text-xs text-muted">{u.symptoms.map(symptomLabel).join(', ')}</p>}
      {u.note && <p className="mt-1">“{u.note}”</p>}
    </li>
  )
}

/**
 * Patient sends a quick symptom update to their doctor. Linked to the latest open episode report when there is one.
 * caseId / doctorId can be fixed by the parent (e.g. inside a report card).
 */
export default function SymptomUpdate({ profile, circle, cases = [], caseId: fixedCase, doctorId: fixedDoctor, compact }) {
  const toast = useToast()
  const doctors = circle.filter((m) => m.role === 'doctor')
  const recent = cases.find((c) => Date.now() - new Date(c.created_at).getTime() < 7 * 864e5 && c.status !== 'declined')
  const caseId = fixedCase || recent?.id || null
  const linked = cases.find((c) => c.id === caseId)
  const [doctorId, setDoctorId] = useState(fixedDoctor || linked?.doctor_id || doctors[0]?.member_id || '')
  const [pain, setPain] = useState(linked?.report?.pain_level ?? 5)
  const [trend, setTrend] = useState('same')
  const [symptoms, setSymptoms] = useState([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState([])
  useEffect(() => api.watchMyUpdates(profile.id, setMine), [profile.id])
  useEffect(() => { if (!doctorId && (linked?.doctor_id || doctors[0])) setDoctorId(linked?.doctor_id || doctors[0].member_id) }, [linked, doctors, doctorId])

  const toggle = (k) => setSymptoms((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))
  const send = async () => {
    setBusy(true)
    try { await api.sendSymptomUpdate(profile, { doctorId, caseId, pain_level: pain, symptoms, trend, note }) }
    catch (e) { setBusy(false); return toast.error(api.friendly(e)) }
    setBusy(false); setNote(''); setSymptoms([])
    toast.success(`Update sent to ${doctors.find((d) => d.member_id === doctorId)?.full_name || 'your doctor'}`)
  }

  const shown = mine.filter((u) => (fixedCase ? u.case_id === fixedCase : true)).slice(0, compact ? 3 : 5)
  if (!doctors.length) return compact ? null : (
    <Card title="Update your doctor" icon={Activity}><p className="text-sm text-muted">Add your doctor to your care circle to send live symptom updates.</p></Card>
  )

  const body = (
    <div className="space-y-4">
      <Slider label="Pain now" value={pain} onChange={setPain} unit="/10" valueTone={painTone(pain)} color="var(--c-pain)" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">Since last time</span>
        <Tabs tabs={TRENDS} value={trend} onChange={setTrend} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SYMPTOMS.map((s) => (
          <button key={s.key} type="button" onClick={() => toggle(s.key)} aria-pressed={symptoms.includes(s.key)}
            className={cx('rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer', symptoms.includes(s.key) ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:text-ink')}>
            {s.label}
          </button>
        ))}
      </div>
      <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputClass, 'h-auto py-2.5 text-sm')}
        placeholder="e.g. Took my medicine at 2 PM, nausea is easing, still can't look at screens" aria-label="Note for the doctor" />
      <div className="flex flex-wrap items-center gap-2">
        {!fixedDoctor && doctors.length > 1 && (
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={cx(inputClass, 'h-10 w-auto cursor-pointer text-sm')} aria-label="Doctor">
            {doctors.map((d) => <option key={d.member_id} value={d.member_id}>{d.full_name}</option>)}
          </select>
        )}
        <Button icon={Send} loading={busy} onClick={send} className="flex-1">Send update to {doctors.find((d) => d.member_id === doctorId)?.full_name || 'doctor'}</Button>
      </div>
      {shown.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Recent updates</p>
          <ul className="space-y-2">{shown.map((u) => <UpdateRow key={u.id} u={u} showSeen />)}</ul>
        </div>
      )}
    </div>
  )
  if (compact) return body
  return (
    <Card title="Update your doctor" icon={Activity} tone="info"
      subtitle={linked ? `Live updates on your ${new Date(linked.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} report, so your doctor can keep a check.` : 'Quick symptom check-ins your doctor sees live.'}>
      {body}
    </Card>
  )
}
