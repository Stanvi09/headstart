import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { HeartHandshake, Moon, Activity, Droplets, UtensilsCrossed, TrendingDown, TrendingUp, Minus, AlertTriangle, BadgeCheck, MessageCircleHeart, CalendarCheck, Bell, HandHeart, Stethoscope, Radio } from 'lucide-react'
import { PageHeader, Card, Avatar, EmptyState, Spinner, PrivacyNote, Badge, Button, cx, toneClass } from '../../components/ui'
import { SeverityBadge } from '../../components/cases'
import { severityInfo } from '../../lib/ollama'
import { statusInfo } from '../../lib/alerts'
import * as api from '../../lib/api'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import { timeAgo, shortDay } from '../../lib/date'
import { useToast } from '../../context/ToastContext'

function Metric({ icon: Icon, label, now, prev, unit = '', better = 'lower', digits = 1 }) {
  const n = now == null ? null : Number(now), p = prev == null ? null : Number(prev)
  const diff = n != null && p != null ? n - p : 0
  const improving = better === 'lower' ? diff < 0 : diff > 0
  const Trend = Math.abs(diff) < 0.05 ? Minus : diff > 0 ? TrendingUp : TrendingDown
  const tone = Math.abs(diff) < 0.05 ? 'neutral' : improving ? 'ok' : 'warn'
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><Icon size={15} /> {label}</p>
      <p className="mt-2 font-display text-2xl font-semibold">{n == null ? '—' : n.toFixed(digits)}{unit}</p>
      <p className={cx('mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', toneClass(tone))}>
        <Trend size={12} /> {p == null ? 'no data last week' : `${Math.abs(diff).toFixed(digits)}${unit} vs last week`}
      </p>
    </div>
  )
}

function summaryText(name, w, l) {
  if (!w || !w.days_logged) return `${name} hasn’t logged this week. A gentle check-in call might help.`
  const parts = []
  if (w.avg_sleep < 6) parts.push('sleep has been short (often exam pressure)')
  if (w.severe_days > 0) parts.push(`${w.severe_days} severe headache day${w.severe_days > 1 ? 's' : ''}`)
  if (w.skipped_meal_days >= 3) parts.push('meals are being skipped')
  if (l && w.headache_days < l.headache_days) parts.push('fewer headache days than last week')
  return parts.length ? `This week: ${parts.join(', ')}.` : 'A steady week. Sleep, meals and headaches look under control.'
}

/** One episode alert: what happened, how bad, what the doctor said, how to help. */
function EpisodeAlert({ a, me }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const sev = a.confirmed_severity || a.ai_severity
  const info = severityInfo(sev)
  const first = a.student_name.split(' ')[0]
  const recent = Date.now() - new Date(a.created_at).getTime() < 2 * 864e5
  const ack = async () => {
    setBusy(true)
    try { await api.ackCaseAlert(a.id, me); toast.success(`${first} can see you’re on it.`) } catch (e) { toast.error(api.friendly(e)) }
    setBusy(false)
  }
  return (
    <div className={cx('rounded-2xl border p-4 fade-up', recent && sev === 'severe' ? 'border-danger/50 bg-danger-soft/30' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-2">
        <Avatar name={a.student_name} size={36} />
        <p className="font-semibold">{a.student_name}</p>
        <SeverityBadge severity={sev} prefix={a.confirmed_severity ? 'Doctor:' : 'AI estimate:'} />
        {a.red_flags && <Badge tone="danger">Urgent signs</Badge>}
        <span className="ml-auto text-xs text-muted">{timeAgo(a.created_at)}</span>
      </div>
      <p className="mt-3 text-sm">
        {first} reported a migraine episode (pain {a.pain_level}/10).{' '}
        {a.status === 'awaiting_doctor' ? `${a.doctor_name} is reviewing it.`
          : a.status === 'certified' ? `${a.doctor_name} confirmed it as ${sev}${a.rest_days ? ` and advised ${a.rest_days} rest day${a.rest_days > 1 ? 's' : ''}` : ''}. Their professors have the certificate.`
          : `${a.doctor_name} reviewed it.`}
      </p>
      {recent && a.red_flags && <p className="mt-2 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger"><AlertTriangle size={16} className="mt-0.5 shrink-0" />They reported warning signs that need urgent care. Call them now; if you can’t reach them, call campus emergency or 112.</p>}
      {recent && <p className={cx('mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm', toneClass(info.tone))}><HandHeart size={16} className="mt-0.5 shrink-0" /><span className="text-ink">{info.help}</span></p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {a.ack_by ? <Badge tone="ok" icon={BadgeCheck}>{a.ack_by === me.id ? 'You’re on it' : `${a.ack_name} is on it`} · {timeAgo(a.ack_at)}</Badge>
          : recent ? <Button size="sm" variant="ok" icon={HandHeart} loading={busy} onClick={ack}>I’m on it</Button> : null}
        {a.status === 'awaiting_doctor' && <span className="inline-flex items-center gap-1 text-xs text-muted"><Stethoscope size={13} /> Waiting for the doctor</span>}
      </div>
    </div>
  )
}

export default function ParentDashboard() {
  const toast = useToast()
  const { profile } = useAuth()
  const [rows, setRows] = useState(null)
  const [caseAlerts, setCaseAlerts] = useState(null)
  const seen = useRef(null)
  const { alerts, acknowledge } = useLiveAlerts((a) => toast.info(`${a.student_name.split(' ')[0]}: ${a.status_type}`))
  useEffect(() => api.watchDigestsForMe(profile.id, setRows), [profile.id])
  useEffect(() => api.watchCaseAlertsForMe(profile.id, (list) => {
    if (seen.current) for (const a of list) {
      const old = seen.current[a.id]
      if (!old) toast.error(`${a.student_name.split(' ')[0]} reported a ${a.ai_severity} migraine episode`)
      else if (old !== a.status && a.status === 'certified') toast.info(`${a.doctor_name} confirmed ${a.student_name.split(' ')[0]}’s episode as ${a.confirmed_severity}`)
    }
    seen.current = Object.fromEntries(list.map((a) => [a.id, a.status]))
    setCaseAlerts(list)
  }), [profile.id, toast])
  if (!rows || !caseAlerts) return <Spinner />

  const live = Object.values(alerts).filter((a) => a.is_active)
  const kids = rows.map((d) => ({ id: d.student_id, name: d.full_name, this_week: d.this_week, last_week: d.last_week }))
  const open = caseAlerts.filter((a) => Date.now() - new Date(a.created_at).getTime() < 7 * 864e5)
  const older = caseAlerts.filter((a) => !open.includes(a))

  return (
    <div>
      <PageHeader eyebrow={profile.role === 'friend' ? 'Friend' : 'Parent / Guardian'} title={`Hi ${profile.full_name.split(' ')[0]}`}>
        You’re alerted when someone you support reports a migraine episode, with how serious it is and how you can help.
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {live.map((a) => {
            const s = statusInfo(a.status_type)
            return (
              <div key={a.student_id} className={cx('flex flex-wrap items-start gap-3 rounded-2xl p-4 fade-up', toneClass(s.tone))}>
                <Radio size={18} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1 text-sm text-ink">
                  <p className="font-semibold">{a.student_name}: {a.status_type} <span className="font-normal text-muted">· {timeAgo(a.updated_at)}</span></p>
                  {a.message && <p>“{a.message}”</p>}
                  <p className="mt-1 text-muted">{s.cue}</p>
                </div>
                {a.ack_by ? <Badge tone="ok">{a.ack_name} responded</Badge> : <Button size="sm" variant="outline" onClick={() => acknowledge(a.student_id)}>I’m on it</Button>}
              </div>
            )
          })}

          <Card title="Episode alerts" icon={Bell} tone="danger" subtitle="Last 7 days">
            {open.length ? <div className="space-y-3">{open.map((a) => <EpisodeAlert key={a.id} a={a} me={profile} />)}</div>
              : <EmptyState icon={Bell} title="No recent episodes">You’ll get an alert here the moment they report one.</EmptyState>}
            {older.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-semibold text-muted">Earlier episodes ({older.length})</summary>
                <ul className="mt-2 space-y-1">
                  {older.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2"><span>{shortDay(a.created_at.slice(0, 10))}</span><span className="text-muted">{a.student_name}</span><SeverityBadge severity={a.confirmed_severity || a.ai_severity} /></li>)}
                </ul>
              </details>
            )}
          </Card>

          {!kids.length && !caseAlerts.length && <Card><EmptyState icon={HeartHandshake} title="Nothing shared yet">Ask them to add your email to their HeadStart care circle.</EmptyState></Card>}
          {kids.map((k) => {
            const w = k.this_week, l = k.last_week
            return (
              <Card key={k.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={k.name} size={48} />
                  <div className="flex-1">
                    <p className="font-display text-2xl font-semibold">{k.name}</p>
                    <p className="flex items-center gap-1.5 text-sm text-muted"><CalendarCheck size={14} /> Logged {w?.days_logged || 0} of 7 days this week</p>
                  </div>
                  {w?.certificates > 0 && <Badge tone="info" icon={BadgeCheck}>{w.certificates} medical certificate{w.certificates > 1 ? 's' : ''} this week</Badge>}
                </div>
                <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[15px]">{summaryText(k.name.split(' ')[0], w, l)}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                  <Metric icon={Moon} label="Avg sleep" now={w?.avg_sleep} prev={l?.avg_sleep} unit="h" better="higher" />
                  <Metric icon={Activity} label="Headache days" now={w?.headache_days} prev={l?.headache_days} digits={0} />
                  <Metric icon={Droplets} label="Avg water" now={w?.avg_hydration} prev={l?.avg_hydration} unit="L" better="higher" />
                  <Metric icon={UtensilsCrossed} label="Skipped-meal days" now={w?.skipped_meal_days} prev={l?.skipped_meal_days} digits={0} />
                </div>
              </Card>
            )
          })}
        </div>
        <div className="space-y-5 lg:col-span-4">
          <Card title="Helping during an episode" icon={MessageCircleHeart}>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>• Keep messages short; screens and noise can make it worse.</li>
              <li>• Practical help beats questions: water, a light snack, a dark quiet room.</li>
              <li>• Help them reach <b className="text-ink">their own</b> prescribed medicine. Never share yours.</li>
              <li>• Call emergency services for sudden worst-ever pain, weakness, confusion, or fever with a stiff neck.</li>
            </ul>
          </Card>
          <PrivacyNote>You see severity, the doctor’s outcome and weekly averages only, as they chose. Never their full report or diary.</PrivacyNote>
        </div>
      </div>
    </div>
  )
}
