import { useEffect, useRef, useState } from 'react'
import { Inbox, Stethoscope, FileCheck2, XCircle, Activity, CalendarDays, Moon, Pill, MonitorSmartphone, ClipboardList, Radio, CheckCheck } from 'lucide-react'
import { UpdateRow } from '../student/SymptomUpdate'
import { Card, Button, Badge, Tabs, EmptyState, Avatar, Stepper, Field, Spinner, PrivacyNote, inputClass, cx } from '../ui'
import { AiReport, SeverityBadge, itemTypeLabel, symptomLabel, RedFlagWarning } from '../cases'
import { SEVERITIES, severityInfo } from '../../lib/ollama'
import { shortDay, timeAgo } from '../../lib/date'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const Fact = ({ icon: Icon, label, value }) => (
  <div className="rounded-xl bg-surface-2/70 px-3 py-2">
    <p className="flex items-center gap-1.5 text-xs text-muted"><Icon size={13} /> {label}</p>
    <p className="font-semibold tabular">{value ?? '—'}</p>
  </div>
)

function ReviewForm({ c, onDone }) {
  const { profile } = useAuth()
  const toast = useToast()
  const [severity, setSeverity] = useState(c.ai.severity)
  const [rest, setRest] = useState(c.ai.rest_days ?? severityInfo(c.ai.severity).rest)
  const [notes, setNotes] = useState('')
  const [remark, setRemark] = useState('')
  const [busy, setBusy] = useState(null)
  useEffect(() => { setSeverity(c.ai.severity); setRest(c.ai.rest_days ?? 0); setNotes(''); setRemark('') }, [c.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (decision) => {
    if (decision === 'decline' && !notes.trim()) return toast.error('Add a short note for the student explaining why.')
    setBusy(decision)
    try { await api.reviewCase(c, profile, { decision, severity, rest_days: rest, notes: notes.trim(), remark: remark.trim() }) }
    catch (e) { setBusy(null); return toast.error(api.friendly(e)) }
    setBusy(null)
    toast.success(decision === 'certify' ? `Certificate issued. ${c.professor_ids?.length ? 'Professors notified.' : ''}` : 'Report declined. The student has been told.')
    onDone?.()
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-sm font-semibold">Confirmed severity</p>
        <Tabs tabs={SEVERITIES.map((s) => ({ value: s, label: severityInfo(s).label + (s === c.ai.severity ? ' (AI)' : '') }))} value={severity}
          onChange={(v) => { setSeverity(v); setRest(severityInfo(v).rest) }} />
      </div>
      <Stepper label="Rest days to certify" value={rest} onChange={setRest} min={0} max={7} />
      <Field label="Note to the student" htmlFor="dnote" hint="Only the student sees this.">
        <textarea id="dnote" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={cx(inputClass, 'h-auto py-2.5')} placeholder="e.g. Rest in a dark room, keep fluids up, come in if it lasts past 72h." />
      </Field>
      <Field label="Remark on the certificate (optional)" htmlFor="dremark" hint="Professors see this. Don’t include symptoms or diagnosis.">
        <input id="dremark" value={remark} onChange={(e) => setRemark(e.target.value)} className={inputClass} placeholder="e.g. Recommend retest rather than extension for in-person exams." />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="ok" size="lg" icon={FileCheck2} loading={busy === 'certify'} onClick={() => submit('certify')} className="flex-1">Confirm & issue certificate</Button>
        <Button variant="outline" size="lg" icon={XCircle} loading={busy === 'decline'} onClick={() => submit('decline')}>Decline</Button>
      </div>
    </div>
  )
}

function CaseDetail({ c, updates = [] }) {
  const r = c.report
  const ctx = c.context || {}
  const unseen = updates.filter((u) => !u.seen_at).map((u) => u.id).join(',')
  useEffect(() => { if (unseen) api.markUpdatesSeen(unseen.split(',')) }, [unseen])
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={c.student_name} size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-semibold">{c.student_name}</p>
            <p className="text-xs text-muted">{c.student_dept || 'Student'} · reported {timeAgo(c.created_at)}</p>
          </div>
          {c.status === 'awaiting_doctor' ? <Badge tone="warn">Needs review</Badge> : c.status === 'certified' ? <Badge tone="ok">Certified</Badge> : <Badge tone="danger">Declined</Badge>}
        </div>
        {r.red_flags?.length > 0 && <RedFlagWarning className="mt-4" />}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="AI severity report" icon={ClipboardList} tone="info">
          <AiReport ai={c.ai} />
        </Card>
        <Card title="Student’s report" icon={Activity}>
          <div className="grid grid-cols-3 gap-2">
            <Fact icon={Activity} label="Pain" value={`${r.pain_level}/10`} />
            <Fact icon={CalendarDays} label="Started" value={new Date(r.onset).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} />
            <Fact icon={Activity} label="Duration" value={`${r.duration_hours} h`} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(r.symptoms || []).length ? r.symptoms.map((s) => <Badge key={s} tone="brand">{symptomLabel(s)}</Badge>) : <span className="text-sm text-muted">No symptoms ticked</span>}
            {(r.red_flags || []).map((f) => <Badge key={f} tone="danger">{f}</Badge>)}
          </div>
          <p className="mt-3 text-sm"><span className="text-muted">Pain points:</span> {r.pain_points}</p>
          {r.notes && <p className="mt-1 text-sm"><span className="text-muted">Notes:</span> {r.notes}</p>}
        </Card>
      </div>

      <Card title="Live symptom updates" icon={Radio} tone="info"
        subtitle={updates.length ? `${updates.length} update${updates.length > 1 ? 's' : ''} since the report · newest first` : 'The student can send pain and symptom updates from their portal. They appear here instantly.'}>
        {updates.length > 0 && (
          <>
            <div className="mb-3 flex items-end gap-1" aria-label="Pain over time">
              {[{ pain_level: r.pain_level, id: 'report' }, ...[...updates].reverse()].map((u, i) => (
                <span key={u.id} title={`Pain ${u.pain_level}/10`} className={cx('w-5 rounded-t', u.pain_level >= 7 ? 'bg-danger' : u.pain_level >= 4 ? 'bg-warn' : 'bg-ok', i === 0 && 'opacity-50')}
                  style={{ height: 6 + u.pain_level * 5 }} />
              ))}
              <span className="ml-2 text-xs text-muted">pain: report → now</span>
            </div>
            <ul className="space-y-2">{updates.map((u) => <UpdateRow key={u.id} u={u} />)}</ul>
          </>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Last 7 days" icon={Moon} subtitle="Attached by the student’s app at report time">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fact icon={CalendarDays} label="Days logged" value={ctx.days_logged} />
            <Fact icon={Moon} label="Avg sleep" value={ctx.avg_sleep != null ? `${ctx.avg_sleep} h` : null} />
            <Fact icon={MonitorSmartphone} label="Avg screen" value={ctx.avg_screen != null ? `${ctx.avg_screen} h` : null} />
            <Fact icon={Activity} label="Headache days" value={ctx.headache_days != null ? `${ctx.headache_days} (${ctx.severe_days} severe)` : null} />
            <Fact icon={Pill} label="Painkiller days" value={ctx.painkiller_days} />
            <Fact icon={Activity} label="Trigger risk" value={ctx.latest_risk != null ? `${ctx.latest_risk}%` : null} />
          </div>
        </Card>
        <Card title="Affected schedule" icon={CalendarDays} subtitle="Goes on the certificate for the professors">
          {(c.schedule || []).length ? (
            <ul className="space-y-2 text-sm">
              {c.schedule.map((i) => (
                <li key={i.id} className="rounded-xl bg-surface-2/70 px-3 py-2"><b>{i.course}</b> <span className="text-muted">· {itemTypeLabel(i.type)} · {i.title} · due {shortDay(i.due)} · {i.professor_name || 'Professor'}</span></li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No deadlines listed.</p>}
        </Card>
      </div>

      <Card title={c.status === 'awaiting_doctor' ? 'Your review' : 'Outcome'} icon={Stethoscope} tone={c.status === 'declined' ? 'danger' : 'ok'}>
        {c.status === 'awaiting_doctor' ? <ReviewForm c={c} /> : (
          <div className="space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={c.review.severity} prefix="Confirmed:" />
              {c.review.severity !== c.ai.severity && <span className="text-muted">changed from AI’s {c.ai.severity}</span>}
              {c.status === 'certified' && <Badge tone="neutral">{c.review.rest_days} rest day{c.review.rest_days === 1 ? '' : 's'} · code {c.certificate?.code}</Badge>}
              <span className="text-xs text-muted">{timeAgo(c.reviewed_at)}</span>
            </p>
            {c.review.notes && <p>Note to student: “{c.review.notes}”</p>}
            {c.review.remark && <p>Certificate remark: “{c.review.remark}”</p>}
          </div>
        )}
      </Card>
    </div>
  )
}

export default function CaseQueue() {
  const { profile } = useAuth()
  const toast = useToast()
  const [cases, setCases] = useState(null)
  const [tab, setTab] = useState('pending')
  const [selected, setSelected] = useState(null)
  const seen = useRef(null)
  const [updates, setUpdates] = useState([])
  const seenUpd = useRef(null)
  useEffect(() => api.watchUpdatesForDoctor(profile.id, (list) => {
    if (seenUpd.current) for (const u of list) if (!seenUpd.current.has(u.id)) toast.info(`Live update from ${u.student_name}: pain ${u.pain_level}/10, ${u.trend}`)
    seenUpd.current = new Set(list.map((u) => u.id))
    setUpdates(list)
  }), [profile.id, toast])

  useEffect(() => api.watchCasesForDoctor(profile.id, (list) => {
    if (seen.current && list.some((c) => !seen.current.has(c.id))) toast.info('New episode report to review')
    seen.current = new Set(list.map((c) => c.id))
    setCases(list)
  }), [profile.id, toast])

  if (!cases) return <Spinner />
  const pending = cases.filter((c) => c.status === 'awaiting_doctor')
    .sort((a, b) => (b.report.red_flags?.length > 0) - (a.report.red_flags?.length > 0) || SEVERITIES.indexOf(b.ai.severity) - SEVERITIES.indexOf(a.ai.severity))
  const reviewed = cases.filter((c) => c.status !== 'awaiting_doctor')
  const list = tab === 'pending' ? pending : reviewed
  const current = cases.find((c) => c.id === selected) || list[0]

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <Card title="Episode reports" icon={Inbox} bodyClass="px-2 pb-2"
          action={<Tabs tabs={[{ value: 'pending', label: 'To review', count: pending.length }, { value: 'reviewed', label: 'Reviewed', count: reviewed.length }]} value={tab} onChange={(v) => { setTab(v); setSelected(null) }} />}>
          {!list.length ? <EmptyState icon={Inbox} title={tab === 'pending' ? 'All caught up' : 'Nothing reviewed yet'}>New reports from students who chose you appear here instantly.</EmptyState> : (
            <div className="space-y-1">
              {list.map((c) => (
                <button key={c.id} onClick={() => setSelected(c.id)}
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer', current?.id === c.id ? 'bg-brand-soft' : 'hover:bg-surface-2')}>
                  <Avatar name={c.student_name} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{c.student_name}</span>
                    <span className="flex flex-wrap items-center gap-1 pt-0.5">
                      <SeverityBadge severity={c.status === 'awaiting_doctor' ? c.ai.severity : c.review.severity} prefix={c.status === 'awaiting_doctor' ? 'AI:' : ''} />
                      {c.report.red_flags?.length > 0 && <Badge tone="danger">urgent</Badge>}
                      <span className="text-[11px] text-muted">{timeAgo(c.created_at)}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card title="Live symptom updates" icon={Radio} tone="info" bodyClass="px-3 pb-3"
          action={updates.some((u) => !u.seen_at) && <Badge tone="info">{updates.filter((u) => !u.seen_at).length} new</Badge>}>
          {!updates.length ? <p className="px-2 text-sm text-muted">Patients’ pain and symptom check-ins appear here as they send them.</p> : (
            <ul className="space-y-2">
              {updates.slice(0, 6).map((u) => (
                <li key={u.id}>
                  <button onClick={() => {
                    const target = cases.find((c) => c.id === u.case_id)
                    if (target) { setTab(target.status === 'awaiting_doctor' ? 'pending' : 'reviewed'); setSelected(target.id) }
                    else api.markUpdatesSeen([u.id])
                  }} className={cx('w-full text-left cursor-pointer', !u.seen_at && 'ring-2 ring-info/40 rounded-xl')}>
                    <ul><UpdateRow u={u} showName /></ul>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {updates.some((u) => !u.seen_at && !u.case_id) && (
            <Button size="sm" variant="ghost" icon={CheckCheck} className="mt-2" onClick={() => api.markUpdatesSeen(updates.filter((u) => !u.seen_at && !u.case_id).map((u) => u.id))}>Mark all general updates seen</Button>
          )}
        </Card>
        <PrivacyNote>You see full reports only from students who sent them to you. Professors only receive the certificate: severity, rest days and deadlines.</PrivacyNote>
      </div>
      <div className="lg:col-span-8">
        {current ? <CaseDetail key={current.id} c={current} updates={updates.filter((u) => u.case_id === current.id)} /> : <Card><EmptyState icon={Stethoscope} title="No report selected">Pick a report on the left.</EmptyState></Card>}
      </div>
    </div>
  )
}

