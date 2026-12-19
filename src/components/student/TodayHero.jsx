import { Moon, Droplets, MonitorSmartphone, PenLine, Sparkles, Zap, Coffee, ClipboardPlus } from 'lucide-react'
import { ActivityRings, cx } from '../ui'
import PhoneScreenTime from './PhoneScreenTime'
import { riskLevel } from '../../lib/risk'
import { fmtMins } from '../../lib/date'

const LEVEL_TEXT = { Low: 'Low risk', Moderate: 'Moderate risk', High: 'High risk' }

/** Big readiness-style card: risk ring + active triggers + today's top tip. */
export function RiskHero({ name, greeting, score, factors, tip, isSaved, onLog, onAttack, onReport }) {
  const lvl = riskLevel(score)
  const R = 62, C = 2 * Math.PI * R
  const active = factors.filter((f) => f.active)
  return (
    <section className="hero-grad relative overflow-hidden rounded-[26px] p-6 text-white shadow-card fade-up amber:text-ink sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-white/5" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="relative mx-auto h-[156px] w-[156px] shrink-0 sm:mx-0">
          <svg viewBox="0 0 156 156" className="h-full w-full -rotate-90" role="img" aria-label={`Migraine risk ${score} percent`}>
            <circle cx="78" cy="78" r={R} fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="14" />
            <circle cx="78" cy="78" r={R} fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - score / 100) || 0.001} style={{ transition: 'stroke-dashoffset .6s ease' }} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className={cx('font-display font-bold leading-none tabular', score >= 100 ? 'text-[36px]' : 'text-[44px]')}>{score}<span className="text-xl opacity-70">%</span></div>
              <div className="mt-1 text-[11px] font-bold uppercase tracking-wider opacity-80">migraine risk</div>
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium opacity-80">{greeting}, {name}</p>
          <h2 className="mt-1 font-display text-[26px] font-bold leading-tight">
            {LEVEL_TEXT[lvl.label]}{!isSaved && <span className="ml-2 align-middle text-xs font-semibold opacity-70">(live preview)</span>}
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug opacity-90">{tip.key === 'none' ? 'No active triggers. Keep your routine steady.' : `${tip.title}: ${tip.tips[0]}`}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {active.length ? active.map((f) => (
              <span key={f.key} className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold backdrop-blur amber:bg-black/25">
                +{f.points} · {f.label}
              </span>
            )) : <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold"><Sparkles size={12} /> All clear</span>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button onClick={onLog} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#312e81] shadow-sm transition hover:brightness-95 cursor-pointer amber:bg-brand amber:text-brand-ink">
              <PenLine size={16} /> {isSaved ? 'Update check-in' : '30-second check-in'}
            </button>
            <button onClick={onAttack} className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/25 cursor-pointer amber:bg-black/25 amber:text-ink amber:ring-line">
              <Zap size={16} /> Migraine starting?
            </button>
            {onReport && (
              <button onClick={onReport} className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/25 cursor-pointer amber:bg-black/25 amber:text-ink amber:ring-line">
                <ClipboardPlus size={16} /> Report an episode
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Sleep / water / screen activity rings. */
export function RingsCard({ sleep, water, screenMins, screenLimitH, caffeine = 0, onAdd, adding, manualScreenH = 0, autoMins = 0 }) {
  const rings = [
    { label: 'Sleep', value: sleep ?? 0, max: 8, color: 'var(--c-sleep)', display: sleep != null ? `${sleep}h` : '—', goal: 'of 8h', icon: Moon },
    { label: 'Water', value: water ?? 0, max: 2.5, color: 'var(--c-water)', display: water != null ? `${water}L` : '—', goal: 'of 2.5L', icon: Droplets },
    { label: 'Screen', value: screenMins / 60, max: screenLimitH, color: 'var(--c-screen)', display: fmtMins(screenMins), goal: `of ${screenLimitH}h budget`, icon: MonitorSmartphone },
  ]
  return (
    <section className="flex h-full flex-col rounded-[26px] border border-line/70 bg-surface p-6 shadow-card fade-up">
      <h3 className="font-display text-[17px] font-semibold">Today’s rings</h3>
      <p className="text-[13px] text-muted">Close sleep and water; keep screen inside its budget.</p>
      <div className="mt-4 flex flex-1 flex-wrap items-center justify-center gap-6">
        <ActivityRings rings={rings} size={168} stroke={15} />
        <ul className="min-w-[180px] flex-1 space-y-3">
          {rings.map((r) => {
            const over = r.label === 'Screen' && r.value > r.max
            return (
              <li key={r.label} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${r.color} 15%, transparent)`, color: r.color }}><r.icon size={17} /></span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted">{r.label}</p>
                  <p className={cx('font-display text-lg font-bold leading-tight tabular', over && 'text-danger')}>
                    {r.display} <span className="text-xs font-medium text-muted">{r.goal}</span>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {onAdd && <PhoneScreenTime manualH={manualScreenH} autoMins={autoMins} saving={adding} onSave={(h) => onAdd('screen_time_hours', h, true)} />}
      {onAdd && (
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
          <button onClick={() => onAdd('hydration_liters', 0.25)} disabled={adding}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-bold transition hover:brightness-95 disabled:opacity-60 cursor-pointer"
            style={{ background: 'color-mix(in oklab, var(--c-water) 14%, transparent)', color: 'var(--c-water)' }}>
            <Droplets size={15} /> +250 ml
          </button>
          <button onClick={() => onAdd('caffeine_cups', 1)} disabled={adding}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-3 py-2.5 text-sm font-bold text-muted transition hover:text-ink disabled:opacity-60 cursor-pointer">
            <Coffee size={15} /> +1 <span className="tabular font-semibold opacity-70">({caffeine} today)</span>
          </button>
        </div>
      )}
    </section>
  )
}
