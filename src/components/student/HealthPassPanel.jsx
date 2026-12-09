import { useState } from 'react'
import { BadgeCheck, Lock, Copy, Clock, Send, Trash2, ShieldCheck } from 'lucide-react'
import { Card, Button, Badge, cx } from '../ui'
import { PASS_PAIN, PASS_RISK } from '../../lib/risk'
import { timeAgo, timeLeft, fmtMins } from '../../lib/date'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const STATUS = { pending: ['warn', 'Awaiting review'], approved: ['ok', 'Approved'], declined: ['danger', 'Declined'] }

export function PassTicket({ pass, footer }) {
  const [tone, label] = STATUS[pass.status]
  const expired = pass.status === 'approved' && pass.expires_at && new Date(pass.expires_at) < new Date()
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-surface-2">
      <div className={cx('absolute inset-y-0 left-0 w-1.5', pass.status === 'approved' ? 'bg-ok' : pass.status === 'declined' ? 'bg-danger' : 'bg-warn')} />
      <div className="p-3.5 pl-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck size={15} className="text-brand" /> For {pass.target_role === 'professor' ? 'Professor' : 'Lab Assistant'}
          </span>
          <Badge tone={expired ? 'neutral' : tone}>{expired ? 'Expired' : label}</Badge>
        </div>
        <p className="mt-2 text-[13px] text-ink">{pass.verified_trigger_summary}</p>
        {pass.request_note && <p className="mt-1 text-[13px] italic text-muted">“{pass.request_note}”</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>Risk <b className="text-ink">{pass.risk_score}%</b> · Pain <b className="text-ink">{pass.pain_level}/10</b></span>
          {pass.screen_proof_mins > 0 && <span>Screen proof <b className="text-ink">{fmtMins(pass.screen_proof_mins)}</b></span>}
          <span>Code <b className="font-mono tracking-wider text-ink">{pass.verification_code}</b></span>
          <span>{timeAgo(pass.created_at)}</span>
        </div>
        {pass.status !== 'pending' && (
          <p className="mt-2 text-xs text-muted">
            {pass.status === 'approved' ? 'Approved' : 'Reviewed'} by <b className="text-ink">{pass.approver_name}</b>
            {pass.status === 'approved' && pass.expires_at && !expired && <> · <Clock size={11} className="inline" /> {timeLeft(pass.expires_at)}</>}
            {pass.review_note && <span className="mt-1 block rounded-lg bg-surface px-2 py-1 text-ink">💬 {pass.review_note}</span>}
          </p>
        )}
        {footer}
      </div>
    </div>
  )
}

export default function HealthPassPanel({ latest, passes, logs = [], onChanged }) {
  const toast = useToast()
  const { profile } = useAuth()
  const [target, setTarget] = useState('professor')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const risk = latest?.risk_score ?? 0
  const pain = latest?.pain_level ?? 0
  const eligible = risk >= PASS_RISK && pain >= PASS_PAIN
  const activeFor = (role) => passes.some((p) => p.target_role === role && p.status !== 'declined' && Date.now() - new Date(p.created_at) < 864e5)
  const available = ['professor', 'lab_assistant'].filter((r) => !activeFor(r))
  const chosen = available.includes(target) ? target : available[0]

  const request = async () => {
    setBusy(true)
    try { await api.requestPass(profile, { latest, logs, target: chosen, note: note.trim() }) }
    catch (e) { setBusy(false); return toast.error(e.code === 'permission-denied' ? 'Health Pass is locked: your latest log needs risk ≥ 75% and pain ≥ 6.' : api.friendly(e)) }
    setBusy(false)
    setNote('')
    toast.success('Health Pass sent. You’ll see the decision here instantly.')
    onChanged()
  }
  const withdraw = async (p) => {
    try { await api.withdrawPass(p); onChanged() } catch (e) { toast.error(api.friendly(e)) }
  }

  return (
    <Card title="Verifiable Health Pass" icon={BadgeCheck} tone={eligible ? 'ok' : 'neutral'}
      subtitle="Request 24h academic leeway. Staff see only the badge & trigger summary.">
      {!eligible ? (
        <div className="rounded-xl bg-surface-2 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Lock size={15} /> Locked: unlocks automatically</p>
          {[['Risk score', risk, PASS_RISK, '%'], ['Pain level', pain, PASS_PAIN, '/10']].map(([l, v, t, u]) => (
            <div key={l} className="mt-3">
              <div className="flex justify-between text-xs text-muted"><span>{l}</span><span><b className="text-ink">{v}{u}</b> / needs {t}{u}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-surface"><div className={cx('h-full rounded-full', v >= t ? 'bg-ok' : 'bg-brand')} style={{ width: `${Math.min(100, (v / t) * 100)}%` }} /></div>
            </div>
          ))}
          <p className="mt-3 text-xs text-muted">Passes are verified by the database from your logs and auto-tracked screen time, so staff can trust them.</p>
        </div>
      ) : !available.length ? (
        <div className="rounded-xl border border-ok/40 bg-ok-soft/50 p-4 text-sm">
          <p className="font-semibold text-ok">Unlocked: risk {risk}% and pain {pain}/10</p>
          <p className="mt-1 text-muted">You already have active passes for both your professor and lab assistant today. Their status updates below in real time.</p>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-ok/40 bg-ok-soft/50 p-4 fade-up">
          <p className="text-sm font-semibold text-ok">Unlocked: risk {risk}% and pain {pain}/10</p>
          <div className="grid grid-cols-2 gap-2">
            {[['professor', 'Professor'], ['lab_assistant', 'Lab Assistant']].map(([v, l]) => (
              <button key={v} onClick={() => setTarget(v)} disabled={!available.includes(v)} title={!available.includes(v) ? 'Already sent in the last 24h' : undefined}
                className={cx('rounded-xl border px-3 py-2 text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-40', chosen === v ? 'border-brand bg-surface text-brand' : 'border-line text-muted')}>
                {l}{!available.includes(v) && ' ✓'}
              </button>
            ))}
          </div>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
            placeholder={chosen === 'professor' ? 'What do you need? e.g. 24h extension on DBMS assignment' : 'e.g. low-brightness workstation + 15 extra minutes'}
            className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand" />
          <Button icon={Send} onClick={request} loading={busy} className="w-full">Send verified pass</Button>
        </div>
      )}
      {passes.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your passes</p>
          {passes.slice(0, 4).map((p) => (
            <PassTicket key={p.id} pass={p} footer={
              <div className="mt-2 flex gap-3">
                <button onClick={() => { navigator.clipboard?.writeText(p.verification_code); toast.info('Code copied') }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer"><Copy size={12} /> Copy code</button>
                {p.status === 'pending' && (
                  <button onClick={() => withdraw(p)} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-danger cursor-pointer"><Trash2 size={12} /> Withdraw</button>
                )}
              </div>
            } />
          ))}
        </div>
      )}
    </Card>
  )
}
