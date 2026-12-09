import { Pill, Info } from 'lucide-react'
import { Card, Badge, cx } from '../ui'
import { timeAgo } from '../../lib/date'

/** Painkiller days this month vs medication-overuse (rebound headache) thresholds. */
export default function MedSafety({ monthLogs, lastMedAt }) {
  const days = monthLogs.filter((l) => (l.painkiller_count || 0) > 0).length
  const tone = days >= 15 ? 'danger' : days >= 8 ? 'warn' : 'ok'
  const label = days >= 15 ? 'Over the limit' : days >= 10 ? 'At the limit' : days >= 8 ? 'Getting close' : 'Safe range'
  const pct = Math.min(100, (days / 15) * 100)
  const month = new Date().toLocaleDateString(undefined, { month: 'long' })
  return (
    <Card title="Medication safety" icon={Pill} tone={tone} subtitle={`Painkiller days in ${month}`} action={<Badge tone={tone}>{label}</Badge>}>
      <div className="flex items-baseline gap-1.5">
        <span className="font-display text-[34px] font-bold leading-none tabular">{days}</span>
        <span className="text-sm font-semibold text-muted">days so far</span>
      </div>
      <div className="relative mt-4 h-3 rounded-full bg-surface-2">
        <div className={cx('h-full rounded-full transition-all', tone === 'danger' ? 'bg-danger' : tone === 'warn' ? 'bg-warn' : 'bg-ok')} style={{ width: `${Math.max(3, pct)}%` }} />
        <span className="absolute -top-1 bottom-[-4px] w-0.5 rounded bg-ink/40" style={{ left: `${(10 / 15) * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-muted"><span>0</span><span style={{ marginLeft: '40%' }}>10</span><span>15 days</span></div>
      <p className="mt-3 flex gap-2 text-[13px] leading-snug text-muted">
        <Info size={14} className="mt-0.5 shrink-0" />
        <span>Taking painkillers on 10–15+ days a month can cause rebound headaches. If you’re close, ask the campus doctor about prevention options.</span>
      </p>
      {lastMedAt && <p className="mt-2 text-xs font-semibold text-muted">Last dose logged in Attack Mode: {timeAgo(lastMedAt)}</p>}
    </Card>
  )
}
