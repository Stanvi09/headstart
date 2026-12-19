import { useEffect, useRef, useState } from 'react'
import { Inbox, CheckCircle2, FileCheck2, CalendarClock, RotateCcw, XCircle, Search, ShieldCheck, FileDown, Users } from 'lucide-react'
import { PageHeader, Stat, Card, Button, Badge, Tabs, Input, EmptyState, Avatar, Spinner, PrivacyNote, inputClass, cx } from '../../components/ui'
import { SeverityBadge, DecisionBadge, itemTypeLabel } from '../../components/cases'
import { exportCertificatePdf } from '../../lib/pdf'
import { localDate, shiftDate, shortDay, timeAgo } from '../../lib/date'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const ACTIONS = [
  { value: 'extend', label: 'Extend deadline', icon: CalendarClock },
  { value: 'retest', label: 'Give a retest', icon: RotateCcw },
  { value: 'declined', label: 'Decline', icon: XCircle },
]
const suggestedDate = (cert, item) => shiftDate(item.due > cert.valid_until ? item.due : cert.valid_until, 2)

function ItemDecision({ cert, item, me }) {
  const toast = useToast()
  const defaultAction = ['exam', 'quiz', 'lab', 'presentation'].includes(item.type) ? 'retest' : 'extend'
  const [action, setAction] = useState(defaultAction)
  const [date, setDate] = useState(suggestedDate(cert, item))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const d = cert.decisions?.[me.id]?.[item.id]

  const save = async () => {
    if (action !== 'declined' && !date) return toast.error('Pick the new date.')
    if (action === 'declined' && !note.trim()) return toast.error('Add a short reason for the student.')
    setBusy(true)
    try { await api.decideItem(cert, me, item.id, { action, new_date: date, note: note.trim() }) }
    catch (e) { setBusy(false); return toast.error(api.friendly(e)) }
    setBusy(false); setEditing(false)
    toast.success(action === 'extend' ? `Deadline extended to ${shortDay(date)}` : action === 'retest' ? `Retest set for ${shortDay(date)}` : 'Request declined')
  }

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <b>{item.course}</b>
        <span className="text-muted">{itemTypeLabel(item.type)} · {item.title} · due {shortDay(item.due)}</span>
        {d && !editing && <span className="ml-auto flex items-center gap-2"><DecisionBadge d={d} /><Button size="sm" variant="ghost" onClick={() => { setEditing(true); setAction(d.action); setDate(d.new_date || suggestedDate(cert, item)); setNote(d.note || '') }}>Change</Button></span>}
      </div>
      {d && !editing ? (d.note && <p className="mt-1 text-xs text-muted">“{d.note}”</p>) : (
        <div className="mt-3 space-y-2">
          <Tabs tabs={ACTIONS} value={action} onChange={setAction} />
          <div className="flex flex-wrap gap-2">
            {action !== 'declined' && <Input type="date" value={date} min={localDate()} onChange={(e) => setDate(e.target.value)} className="h-10 w-auto" aria-label={action === 'extend' ? 'New deadline' : 'Retest date'} />}
            <input value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputClass, 'h-10 min-w-[200px] flex-1 text-sm')}
              placeholder={action === 'retest' ? 'e.g. 2 PM in my cabin, same syllabus' : action === 'extend' ? 'Optional note to the student' : 'Reason (required)'} />
            <Button variant={action === 'declined' ? 'outline' : 'ok'} loading={busy} onClick={save}>Save</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function CertificateCard({ cert, me }) {
  const mine = (cert.items || []).filter((i) => i.professor_id === me.id)
  const active = cert.valid_until >= localDate()
  return (
    <div className="rounded-2xl border border-line p-4 fade-up">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={cert.student_name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{cert.student_name}</p>
            <Badge tone="ok" icon={ShieldCheck}>Doctor-certified</Badge>
            <SeverityBadge severity={cert.severity} />
            <Badge tone={active ? 'info' : 'neutral'}>{cert.rest_days} rest day{cert.rest_days === 1 ? '' : 's'} · {shortDay(cert.valid_from)}{cert.valid_until !== cert.valid_from ? `–${shortDay(cert.valid_until)}` : ''}</Badge>
          </div>
          <p className="text-xs text-muted">{cert.student_dept || 'Student'} · {cert.doctor_name} · issued {timeAgo(cert.issued_at)} · code <span className="font-mono font-semibold">{cert.code}</span></p>
          {cert.remark && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm"><span className="text-muted">Doctor’s remark:</span> {cert.remark}</p>}
        </div>
        <Button size="sm" variant="outline" icon={FileDown} onClick={() => exportCertificatePdf(cert)}>PDF</Button>
      </div>
      <div className="mt-4 space-y-2 border-t border-line pt-4">
        {mine.map((i) => <ItemDecision key={i.id} cert={cert} item={i} me={me} />)}
      </div>
    </div>
  )
}

function VerifyCode() {
  const [code, setCode] = useState('')
  const [res, setRes] = useState(undefined)
  const check = async (e) => { e.preventDefault(); setRes((await api.verifyCertCode(code).catch(() => null)) || null) }
  return (
    <Card title="Check a certificate code" icon={Search} subtitle="For a PDF a student shows you directly.">
      <form onSubmit={check} className="flex gap-2">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. 7F3A9C21" maxLength={8} className="font-mono tracking-widest" />
        <Button type="submit" variant="secondary" disabled={code.length < 8}>Check</Button>
      </form>
      {res === null && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">No certificate found with that code.</p>}
      {res && (
        <div className="mt-3 space-y-1 rounded-xl bg-ok-soft/60 px-3 py-3 text-sm fade-up">
          <p className="flex items-center gap-1.5 font-semibold text-ok"><ShieldCheck size={15} /> Genuine · {res.student_name}</p>
          <p>{res.severity} episode, {res.rest_days} rest day{res.rest_days === 1 ? '' : 's'} ({shortDay(res.valid_from)} – {shortDay(res.valid_until)})</p>
          <p className="text-xs text-muted">Issued by {res.doctor_name} · {timeAgo(res.issued_at)}</p>
        </div>
      )}
    </Card>
  )
}

export default function ProfessorDashboard() {
  const { profile } = useAuth()
  const toast = useToast()
  const [certs, setCerts] = useState(null)
  const [tab, setTab] = useState('todo')
  const seen = useRef(null)
  useEffect(() => api.watchCertificatesForProfessor(profile.id, (list) => {
    if (seen.current && list.some((c) => !seen.current.has(c.id))) toast.info('New medical certificate received')
    seen.current = new Set(list.map((c) => c.id))
    setCerts(list)
  }), [profile.id, toast])

  if (!certs) return <Spinner />
  const mineOf = (c) => (c.items || []).filter((i) => i.professor_id === profile.id)
  const undecided = (c) => mineOf(c).filter((i) => !c.decisions?.[profile.id]?.[i.id]).length
  const todo = certs.filter((c) => undecided(c) > 0)
  const done = certs.filter((c) => undecided(c) === 0)
  const allDecisions = certs.flatMap((c) => Object.values(c.decisions?.[profile.id] || {}))
  const weekAgo = Date.now() - 7 * 864e5
  const list = tab === 'todo' ? todo : done

  return (
    <div>
      <PageHeader eyebrow="Professor" title={`Welcome, ${profile.full_name}`}>
        Doctor-confirmed medical certificates for your courses. Decide whether to extend the deadline or give a retest.
      </PageHeader>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Awaiting your decision" value={todo.reduce((n, c) => n + undecided(c), 0)} icon={Inbox} tone="warn" />
        <Stat label="Active certificates" value={certs.filter((c) => c.valid_until >= localDate()).length} icon={FileCheck2} tone="info" sub="Rest period not over yet" />
        <Stat label="Decided this week" value={allDecisions.filter((d) => new Date(d.decided_at) > weekAgo).length} icon={CheckCircle2} tone="ok" />
        <Stat label="Students" value={new Set(certs.map((c) => c.student_id)).size} icon={Users} />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card title="Medical certificates" icon={FileCheck2}
            action={<Tabs tabs={[{ value: 'todo', label: 'To decide', count: todo.length }, { value: 'done', label: 'Decided', count: done.length }]} value={tab} onChange={setTab} />}>
            <div className="mb-4"><PrivacyNote>You see the doctor-confirmed severity, rest period and your own deadlines. Never symptoms, health logs or the AI report.</PrivacyNote></div>
            <div className="space-y-3">
              {list.length ? list.map((c) => <CertificateCard key={c.id} cert={c} me={profile} />)
                : <EmptyState icon={Inbox} title={tab === 'todo' ? 'Nothing waiting' : 'No decisions yet'}>Certificates appear here as soon as a doctor issues one that lists your course.</EmptyState>}
            </div>
          </Card>
        </div>
        <div className="space-y-5 lg:col-span-4">
          <VerifyCode />
          <Card title="Good practice" subtitle="Supporting students with migraines">
            <ul className="space-y-2 text-sm text-muted">
              <li>• A migraine attack typically lasts 4–72 hours; set the new date after the certified rest period.</li>
              <li>• For timed, in-person assessments a retest is usually fairer than an extension.</li>
              <li>• Don’t ask for medical details. The doctor has already confirmed the episode.</li>
              <li>• Spread deadlines across the week. Clustered submissions drive sleep loss.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
