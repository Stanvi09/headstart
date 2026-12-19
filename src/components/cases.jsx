import { Bot, Cpu, FileCheck2, Stethoscope, Send, CalendarClock, RotateCcw, XCircle, Check, CircleDashed, AlertTriangle } from 'lucide-react'
import { Badge, cx } from './ui'
import { severityInfo } from '../lib/ollama'
import { SYMPTOMS } from '../lib/alerts'
import { shortDay } from '../lib/date'

export const ITEM_TYPES = [
  { value: 'assignment', label: 'Assignment' },
  { value: 'exam', label: 'Exam' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'lab', label: 'Lab / practical' },
  { value: 'presentation', label: 'Presentation' },
]
export const itemTypeLabel = (v) => ITEM_TYPES.find((t) => t.value === v)?.label || v
export const symptomLabel = (k) => SYMPTOMS.find((s) => s.key === k)?.label || k

export function SeverityBadge({ severity, prefix, className }) {
  if (!severity) return null
  const s = severityInfo(severity)
  return <Badge tone={s.tone} className={className}>{prefix ? `${prefix} ` : ''}{s.label}</Badge>
}

/** The AI's estimate, with where it came from. */
export function AiReport({ ai, compact }) {
  if (!ai) return null
  const fromModel = ai.source === 'ollama'
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={ai.severity} prefix="AI estimate:" />
        <Badge tone="neutral">Score {ai.score}/10</Badge>
        {ai.rest_days > 0 && <Badge tone="neutral">Suggests {ai.rest_days} rest day{ai.rest_days > 1 ? 's' : ''}</Badge>}
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          {fromModel ? <Bot size={13} /> : <Cpu size={13} />} {fromModel ? `Ollama · ${ai.model}` : 'Rule-based estimate'}
        </span>
      </div>
      <p className="rounded-xl bg-surface-2 px-3.5 py-3 text-[14px] leading-relaxed">{ai.summary}</p>
      {!compact && ai.findings?.length > 0 && (
        <ul className="space-y-1 text-sm">
          {ai.findings.map((f, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{f}</li>)}
        </ul>
      )}
      {!compact && ai.fallback_reason && (
        <p className="text-xs text-muted">Ollama wasn’t used ({ai.fallback_reason}), so HeadStart’s rule engine made this estimate.</p>
      )}
    </div>
  )
}

const STEP_DEFS = [
  { key: 'reported', label: 'Reported', icon: Send },
  { key: 'ai', label: 'AI assessed', icon: Bot },
  { key: 'doctor', label: 'Doctor review', icon: Stethoscope },
  { key: 'cert', label: 'Certificate', icon: FileCheck2 },
  { key: 'prof', label: 'Professor decision', icon: CalendarClock },
]

/** Progress along report → AI → doctor → certificate → professor. */
export function CaseSteps({ c, cert }) {
  const linkedItems = (c.schedule || []).filter((i) => i.professor_id)
  const decided = cert ? linkedItems.filter((i) => cert.decisions?.[i.professor_id]?.[i.id]).length : 0
  const state = {
    reported: 'done', ai: 'done',
    doctor: c.status === 'awaiting_doctor' ? 'current' : c.status === 'declined' ? 'failed' : 'done',
    cert: c.status === 'certified' ? 'done' : c.status === 'declined' ? 'skipped' : 'todo',
    prof: c.status !== 'certified' ? (c.status === 'declined' ? 'skipped' : 'todo')
      : !linkedItems.length ? 'skipped' : decided === linkedItems.length ? 'done' : 'current',
  }
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2">
      {STEP_DEFS.map((s, i) => {
        const st = state[s.key]
        const Icon = st === 'done' ? Check : st === 'failed' ? XCircle : st === 'current' ? s.icon : CircleDashed
        return (
          <li key={s.key} className="flex items-center gap-1">
            <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
              st === 'done' && 'bg-ok-soft text-ok', st === 'current' && 'bg-brand-soft text-brand', st === 'failed' && 'bg-danger-soft text-danger',
              (st === 'todo' || st === 'skipped') && 'bg-surface-2 text-muted', st === 'skipped' && 'line-through opacity-70')}>
              <Icon size={13} /> {s.label}{s.key === 'prof' && linkedItems.length > 0 && c.status === 'certified' ? ` ${decided}/${linkedItems.length}` : ''}
            </span>
            {i < STEP_DEFS.length - 1 && <span className="h-px w-3 bg-line" />}
          </li>
        )
      })}
    </ol>
  )
}

export function DecisionBadge({ d }) {
  if (!d) return <Badge tone="neutral">Awaiting professor</Badge>
  if (d.action === 'extend') return <Badge tone="ok" icon={CalendarClock}>Extended to {shortDay(d.new_date)}</Badge>
  if (d.action === 'retest') return <Badge tone="ok" icon={RotateCcw}>Retest on {shortDay(d.new_date)}</Badge>
  return <Badge tone="danger" icon={XCircle}>Not granted</Badge>
}

export function RedFlagWarning({ className }) {
  return (
    <div className={cx('flex items-start gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger', className)} role="alert">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <p><b>Red-flag signs reported.</b> Don’t wait for the review: go to the health centre now or call 108 / 112.</p>
    </div>
  )
}
