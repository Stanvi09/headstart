import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Check, X, Inbox, Search, ShieldCheck, Clock } from 'lucide-react'
import * as api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { timeAgo, timeLeft, fmtMins } from '../lib/date'
import { useToast } from '../context/ToastContext'
import { Card, Button, Badge, Tabs, EmptyState, Avatar, Input, Spinner, PrivacyNote, cx } from './ui'

function PassRow({ pass, student, onReview }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(null)
  const review = async (status) => { setBusy(status); await onReview(pass.id, status, note); setBusy(null) }
  const expired = pass.expires_at && new Date(pass.expires_at) < new Date()
  return (
    <div className="rounded-2xl border border-line p-4 fade-up">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={student?.full_name || pass.student_name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{student?.full_name || pass.student_name || 'Student'}</p>
            <Badge tone="ok" icon={ShieldCheck}>Server-verified</Badge>
            <Badge tone="danger">Risk {pass.risk_score}%</Badge>
            <Badge tone="warn">Pain {pass.pain_level}/10</Badge>
          </div>
          <p className="text-xs text-muted">{student?.department_or_hostel || pass.student_dept} · requested {timeAgo(pass.created_at)} · code <span className="font-mono font-semibold">{pass.verification_code}</span></p>
          <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm"><b>Verified triggers:</b> {pass.verified_trigger_summary}</p>
          {pass.screen_proof_mins > 0 && <p className="mt-1 text-xs text-muted">Includes {fmtMins(pass.screen_proof_mins)} of auto-tracked screen exposure.</p>}
          {pass.request_note && <p className="mt-2 text-sm"><span className="text-muted">Request:</span> “{pass.request_note}”</p>}
        </div>
      </div>
      {pass.status === 'pending' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note to student (e.g. 'Submit by Fri 5 PM')" className="h-10 min-w-[240px] flex-1 text-sm" />
          <Button variant="ok" icon={Check} onClick={() => review('approved')} loading={busy === 'approved'}>Approve 24h leeway</Button>
          <Button variant="outline" icon={X} onClick={() => review('declined')} loading={busy === 'declined'}>Decline</Button>
        </div>
      ) : (
        <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
          <Badge tone={pass.status === 'approved' ? (expired ? 'neutral' : 'ok') : 'danger'}>{pass.status === 'approved' && expired ? 'expired' : pass.status}</Badge>
          by {pass.approver_name} {timeAgo(pass.approved_at)}
          {pass.status === 'approved' && !expired && <span className="inline-flex items-center gap-1"><Clock size={12} />{timeLeft(pass.expires_at)}</span>}
          {pass.review_note && <span>· “{pass.review_note}”</span>}
        </p>
      )}
    </div>
  )
}

export function VerifyCode() {
  const [code, setCode] = useState('')
  const [res, setRes] = useState(undefined)
  const check = async (e) => {
    e.preventDefault()
    const data = await api.verifyPassCode(code).catch(() => null)
    setRes(data || null)
  }
  return (
    <Card title="Verify a pass code" icon={Search} subtitle="For students outside your circle who show you a code.">
      <form onSubmit={check} className="flex gap-2">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. 7F3A9C21" maxLength={8} className="font-mono tracking-widest" />
        <Button type="submit" variant="secondary" disabled={code.length < 8}>Check</Button>
      </form>
      {res === null && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">No pass found with that code.</p>}
      {res && (
        <div className="mt-3 space-y-1 rounded-xl bg-ok-soft/60 px-3 py-3 text-sm fade-up">
          <p className="flex items-center gap-1.5 font-semibold text-ok"><ShieldCheck size={15} /> Genuine pass · {res.student_name}</p>
          <p>{res.summary}</p>
          <p className="text-xs text-muted">Risk {res.risk_score}% · pain {res.pain_level}/10 · {res.status}{res.expires_at ? ` · ${timeLeft(res.expires_at)}` : ''} · issued {timeAgo(res.created_at)}</p>
        </div>
      )}
    </Card>
  )
}

export default function PassQueue({ targetRole, byId, title = 'Health Pass queue' }) {
  const toast = useToast()
  const { profile } = useAuth()
  const [passes, setPasses] = useState(null)
  const [tab, setTab] = useState('pending')
  const seen = useRef(null)
  useEffect(() => api.watchPassesForMe(profile.id, (all) => {
    const mine = all.filter((p) => p.target_role === targetRole)
    if (seen.current && mine.some((p) => !seen.current.has(p.id))) toast.info('New Health Pass request received')
    seen.current = new Set(mine.map((p) => p.id))
    setPasses(mine)
  }), [profile.id, targetRole, toast])

  const review = async (id, status, note) => {
    const pass = passes.find((p) => p.id === id)
    try { await api.reviewPass(pass, profile, status, note.trim()) } catch (e) { return toast.error(api.friendly(e)) }
    toast.success(status === 'approved' ? 'Approved. The student sees it instantly.' : 'Pass declined.')
  }

  if (!passes) return <Spinner />
  const pending = passes.filter((p) => p.status === 'pending')
  const reviewed = passes.filter((p) => p.status !== 'pending')
  const list = tab === 'pending' ? pending : reviewed
  return (
    <Card title={title} icon={BadgeCheck}
      action={<Tabs tabs={[{ value: 'pending', label: 'Pending', count: pending.length }, { value: 'reviewed', label: 'Reviewed', count: reviewed.length }]} value={tab} onChange={setTab} />}>
      <div className="mb-4"><PrivacyNote>You see verified badges and trigger summaries only, never private diaries or raw health logs.</PrivacyNote></div>
      <div className={cx('space-y-3')}>
        {list.length ? list.map((p) => <PassRow key={p.id} pass={p} student={byId[p.student_id]} onReview={review} />)
          : <EmptyState icon={Inbox} title={tab === 'pending' ? 'No pending passes' : 'Nothing reviewed yet'}>New requests appear here in real time.</EmptyState>}
      </div>
    </Card>
  )
}
