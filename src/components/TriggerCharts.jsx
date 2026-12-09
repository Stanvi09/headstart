import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts'
import { UtensilsCrossed } from 'lucide-react'
import { shortDay, weekday } from '../lib/date'
import { effectiveScreenHours } from '../lib/risk'

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-ink">{weekday(label)}, {shortDay(label)}</p>
      <p className="text-muted">Pain <b className="text-ink">{d.pain}/10</b></p>
      <p className="text-muted">Sleep <b className="text-ink">{d.sleep ?? '—'} h</b></p>
      <p className="text-muted">Screen <b className="text-ink">{d.screen} h</b>{d.auto ? ` (${d.auto} h verified)` : ''}</p>
      <p className="text-muted">Meals <b className="text-ink">{d.skipped ? 'skipped' : 'regular'}</b></p>
      {d.meds > 0 && <p className="text-muted">Painkillers <b className="text-ink">{d.meds}</b></p>}
    </div>
  )
}

const axisProps = { tickLine: false, axisLine: false, fontSize: 11 }

/**
 * Small multiples on one shared x-axis (synced crosshair), not a dual-axis overlay:
 * pain spikes line up visually with sleep, screen time and skipped meals beneath them.
 */
export default function TriggerCharts({ logs, height = 120 }) {
  const data = logs.filter((l) => l.sleep_hours != null).map((l) => ({
    date: l.log_date,
    pain: l.pain_level,
    sleep: l.sleep_hours != null ? Number(l.sleep_hours) : null,
    screen: Math.round(effectiveScreenHours(l) * 10) / 10,
    auto: l.auto_tracked_screen_mins ? Math.round(l.auto_tracked_screen_mins / 6) / 10 : 0,
    skipped: l.skipped_meals,
    meal: l.skipped_meals ? 1 : 0,
    meds: l.painkiller_count,
  }))
  if (!data.length) return <p className="py-8 text-center text-sm text-muted">No logs yet. Charts appear after your first daily log.</p>

  const Panel = ({ title, unit, children, color }) => (
    <div>
      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {title} <span className="font-normal">({unit})</span>
      </div>
      <ResponsiveContainer width="100%" height={height}>{children}</ResponsiveContainer>
    </div>
  )

  return (
    <div className="space-y-3">
      <Panel title="Pain level" unit="0–10" color="var(--c-pain)">
        <BarChart data={data} syncId="triggers" margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="0" />
          <XAxis dataKey="date" hide />
          <YAxis domain={[0, 10]} ticks={[0, 5, 10]} {...axisProps} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--surface-2)' }} />
          <ReferenceLine y={6} stroke="var(--c-pain)" strokeDasharray="3 3" strokeOpacity={0.6} />
          <Bar dataKey="pain" radius={[4, 4, 0, 0]} maxBarSize={22}>
            {data.map((d) => <Cell key={d.date} fill="var(--c-pain)" fillOpacity={d.pain >= 6 ? 1 : 0.45} />)}
          </Bar>
        </BarChart>
      </Panel>
      <Panel title="Sleep" unit="hours · dashed = 5h risk line" color="var(--c-sleep)">
        <LineChart data={data} syncId="triggers" margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" hide />
          <YAxis domain={[0, 10]} ticks={[0, 5, 10]} {...axisProps} />
          <Tooltip content={<Tip />} />
          <ReferenceLine y={5} stroke="var(--c-sleep)" strokeDasharray="3 3" strokeOpacity={0.6} />
          <Line type="monotone" dataKey="sleep" stroke="var(--c-sleep)" strokeWidth={2} dot={{ r: 3.5, strokeWidth: 0, fill: 'var(--c-sleep)' }} activeDot={{ r: 5 }} />
        </LineChart>
      </Panel>
      <Panel title="Screen time" unit="hours · dashed = 4h limit" color="var(--c-screen)">
        <LineChart data={data} syncId="triggers" margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDay} {...axisProps} interval="preserveStartEnd" minTickGap={18} />
          <YAxis domain={[0, 'auto']} {...axisProps} />
          <Tooltip content={<Tip />} />
          <ReferenceLine y={4} stroke="var(--c-screen)" strokeDasharray="3 3" strokeOpacity={0.6} />
          <Line type="monotone" dataKey="screen" stroke="var(--c-screen)" strokeWidth={2} dot={{ r: 3.5, strokeWidth: 0, fill: 'var(--c-screen)' }} activeDot={{ r: 5 }} />
        </LineChart>
      </Panel>
      <div>
        <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
          <UtensilsCrossed size={12} /> Skipped meals <span className="font-normal">(filled = skipped)</span>
        </div>
        <ResponsiveContainer width="100%" height={26}>
          <BarChart data={data} syncId="triggers" margin={{ top: 0, right: 8, left: -22, bottom: 0 }}>
            <XAxis dataKey="date" hide />
            <YAxis domain={[0, 1]} tick={false} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip />} cursor={{ fill: 'var(--surface-2)' }} />
            <Bar dataKey="meal" radius={4} maxBarSize={22} background={{ fill: 'var(--surface-2)', radius: 4 }}>
              {data.map((d) => <Cell key={d.date} fill="var(--warn)" />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
