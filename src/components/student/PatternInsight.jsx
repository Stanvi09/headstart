import { useEffect, useState } from 'react'
import { Sparkles, ChevronDown } from 'lucide-react'
import { Card, Badge, cx } from '../ui'
import { predictTriggerWeights, FEATURES, toFeatureVector } from '../../lib/insights'

export default function PatternInsight({ logs }) {
  const [res, setRes] = useState(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { predictTriggerWeights(logs).then(setRes) }, [logs])
  if (!res) return null
  const top = res.weights.find((w) => w.lift > 0.3 && w.daysWith > 0)
  const latest = [...logs].reverse().find((l) => l.sleep_hours != null)

  return (
    <Card title="AI Pattern Insight" icon={Sparkles} subtitle={`Personal trigger weighting from your last ${res.sampleSize} logged days`}
      action={<Badge tone={res.confidence === 'good' ? 'ok' : res.confidence === 'fair' ? 'warn' : 'neutral'}>{res.confidence} confidence</Badge>}>
      {top ? (
        <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-ink">
          Your strongest trigger looks like <b>{top.label.toLowerCase()}</b>: pain averaged <b>{top.avgPainWith?.toFixed(1)}</b>/10 on those days
          vs <b>{top.avgPainWithout?.toFixed(1)}</b> otherwise.
        </p>
      ) : (
        <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">Not enough contrast yet. Keep logging daily; a pattern usually emerges within 7–14 days.</p>
      )}
      <ul className="mt-4 space-y-3">
        {res.weights.map((w) => (
          <li key={w.key}>
            <div className="flex flex-wrap justify-between gap-x-3 text-[13px]">
              <span className="font-semibold">{w.label}</span>
              <span className="whitespace-nowrap tabular-nums text-muted">{w.daysWith}d · {w.lift > 0 ? '+' : ''}{w.lift.toFixed(1)} pain</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.max(2, w.weight * 100)}%`, opacity: 0.35 + w.weight * 0.65 }} />
            </div>
          </li>
        ))}
      </ul>
      <button onClick={() => setOpen((o) => !o)} className="mt-4 flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink cursor-pointer">
        <ChevronDown size={14} className={cx('transition', open && 'rotate-180')} /> Model details
      </button>
      {open && (
        <div className="mt-2 rounded-xl bg-surface-2 p-3 font-mono text-[11px] leading-relaxed text-muted">
          <p>model: {res.model}</p>
          <p>features: [{FEATURES.map((f) => f.key).join(', ')}]</p>
          {latest && <p>today_vector: [{toFeatureVector(latest).join(', ')}]</p>}
          <p className="mt-1 font-sans">ML-ready: pass a trained Random Forest / Logistic Regression to <code>predictTriggerWeights(logs, {'{ model }'})</code> in src/lib/insights.js.</p>
        </div>
      )}
    </Card>
  )
}
