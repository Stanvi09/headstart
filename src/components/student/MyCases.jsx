import { useState } from 'react'
import { FileDown, FileCheck2, Stethoscope, Trash2, ClipboardList, Plus, ChevronDown, ChevronUp, Activity } from 'lucide-react'
import SymptomUpdate from './SymptomUpdate'
import { Card, Button, Badge, EmptyState, cx } from '../ui'
import { AiReport, CaseSteps, DecisionBadge, SeverityBadge, itemTypeLabel, RedFlagWarning } from '../cases'
import { exportCertificatePdf } from '../../lib/pdf'
import { shortDay, timeAgo } from '../../lib/date'
import * as api from '../../lib/api'
import { useToast } from '../../context/ToastContext'

function CaseCard({ c, cert, defaultOpen, profile, circle, cases }) {
  const toast = useToast()
  const [open, setOpen] = useState(defaultOpen)
  const [busy, setBusy] = useState(false)
  const [updating, setUpdating] = useState(false)
  const canUpdate = profile && c.status !== 'declined' && Date.now() - new Date(c.created_at).getTime() < 7 * 864e5
  const withdraw = async () => {
    setBusy(true)
    try { await api.withdrawCase(c); toast.info('Report withdrawn.') } catch (e) { toast.error(api.friendly(e)); setBusy(false) }
  }
  const r = c.review
  return (
    <div className="rounded-2xl border border-line p-4 fade-up">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full flex-wrap items-center gap-2 text-left cursor-pointer">
        <span className="font-semibold">{new Date(c.created_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <span className="text-xs text-muted">· pain {c.report.pain_level}/10 · {timeAgo(c.created_at)}</span>
        <span className="ml-auto flex items-center gap-2">
          {c.status === 'certified' ? <SeverityBadge severity={r.severity} prefix="Doctor:" /> : c.status === 'declined' ? <Badge tone="danger">Not certified</Badge> : <SeverityBadge severity={c.ai.severity} prefix="AI:" />}
          {open ? <ChevronUp size={16} className="text-muted" /> : <ChevronDown size={16} className="text-muted" />}
        </span>
      </button>
      <div className="mt-3"><CaseSteps c={c} cert={cert} /></div>
      {open && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          {c.report.red_flags?.length > 0 && c.status === 'awaiting_doctor' && <RedFlagWarning />}
          <AiReport ai={c.ai} compact />
          {c.status === 'awaiting_doctor' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft/60 px-4 py-3 text-sm">
              <span className="flex items-center gap-2"><Stethoscope size={16} className="text-brand" /> Waiting for {c.doctor_name} to review.</span>
              <Button size="sm" variant="ghost" icon={Trash2} loading={busy} onClick={withdraw}>Withdraw</Button>
            </div>
          )}
          {canUpdate && (
            <div className="rounded-xl border border-line p-3">
              <button onClick={() => setUpdating((u) => !u)} className="flex w-full items-center gap-2 text-sm font-semibold cursor-pointer">
                <Activity size={16} className="text-info" /> Send {c.doctor_name} a live symptom update
                {updating ? <ChevronUp size={15} className="ml-auto text-muted" /> : <ChevronDown size={15} className="ml-auto text-muted" />}
              </button>
              {updating && <div className="mt-3"><SymptomUpdate compact profile={profile} circle={circle} cases={cases} caseId={c.id} doctorId={c.doctor_id} /></div>}
            </div>
          )}
          {r && (
            <div className={cx('rounded-xl px-4 py-3 text-sm', c.status === 'certified' ? 'bg-ok-soft/60' : 'bg-danger-soft/60')}>
              <p className="font-semibold">
                {c.status === 'certified' ? `${r.by_name} confirmed ${r.severity} severity` : `${r.by_name} did not issue a certificate`}
                {c.status === 'certified' && r.severity !== c.ai.severity && <span className="font-normal text-muted"> (AI said {c.ai.severity})</span>}
              </p>
              {r.notes && <p className="mt-1">“{r.notes}”</p>}
            </div>
          )}
          {cert && (
            <div className="rounded-xl border border-ok/40 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <FileCheck2 size={18} className="text-ok" />
                <p className="font-semibold">Medical certificate</p>
                <Badge tone="neutral">{cert.rest_days} rest day{cert.rest_days === 1 ? '' : 's'}</Badge>
                <span className="text-xs text-muted">{shortDay(cert.valid_from)}{cert.valid_until !== cert.valid_from ? ` – ${shortDay(cert.valid_until)}` : ''} · code <b className="font-mono">{cert.code}</b></span>
                <Button size="sm" variant="outline" icon={FileDown} className="ml-auto" onClick={() => exportCertificatePdf(cert)}>PDF</Button>
              </div>
            </div>
          )}
          {(c.schedule || []).length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">Deadlines</p>
              <ul className="space-y-2">
                {c.schedule.map((i) => {
                  const d = cert?.decisions?.[i.professor_id]?.[i.id]
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2/70 px-3 py-2 text-sm">
                      <span className="font-semibold">{i.course}</span>
                      <span className="text-muted">{itemTypeLabel(i.type)} · {i.title} · due {shortDay(i.due)} · {i.professor_name || 'Professor'}</span>
                      <span className="ml-auto">
                        {c.status !== 'certified' ? <Badge tone="neutral">After certificate</Badge>
                          : !i.professor_id ? <Badge tone="info">Share the PDF</Badge> : <DecisionBadge d={d} />}
                      </span>
                      {d?.note && <span className="w-full text-xs text-muted">“{d.note}” · {d.by_name}</span>}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function MyCases({ cases, certs, onNew, limit, profile, circle = [] }) {
  const byId = Object.fromEntries(certs.map((c) => [c.id, c]))
  const list = limit ? cases.slice(0, limit) : cases
  return (
    <Card title={limit ? 'Latest episode report' : 'My episode reports'} icon={ClipboardList}
      subtitle="Report → AI estimate → doctor → certificate → professor"
      action={<Button size="sm" icon={Plus} onClick={onNew}>New report</Button>}>
      {!cases.length ? (
        <EmptyState icon={ClipboardList} title="No reports yet">When a migraine hits, file a report. Your doctor reviews it and your professors get a certificate.</EmptyState>
      ) : (
        <div className="space-y-3">{list.map((c, i) => <CaseCard key={c.id} c={c} cert={byId[c.id]} defaultOpen={i === 0} profile={profile} circle={circle} cases={cases} />)}</div>
      )}
    </Card>
  )
}
