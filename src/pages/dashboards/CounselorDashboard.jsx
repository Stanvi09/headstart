import { useEffect, useMemo, useState } from 'react'
import { Grid3x3, Moon, Activity, CalendarRange, Lightbulb, ShieldCheck, LineChart as LineIcon } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageHeader, Card, Stat, Spinner, Tabs, EmptyState, PrivacyNote, cx } from '../../components/ui'
import { supabase } from '../../lib/supabaseClient'
import { localDate, shiftDate, shortDay, weekday } from '../../lib/date'
import { EXAM_WINDOW } from '../../data/campus'

const METRICS = [
  { value: 'sleep_deprived_pct', label: 'Sleep-deprived', unit: '%', max: 100, desc: '% of students sleeping under 6h', color: 'var(--c-sleep)' },
  { value: 'headache_pct', label: 'Headache spikes', unit: '%', max: 100, desc: '% of students with pain ≥ 4', color: 'var(--c-pain)' },
  { value: 'avg_screen', label: 'Screen load', unit: 'h', max: 10, desc: 'Average daily screen hours', color: 'var(--c-screen)' },
]

export default function CounselorDashboard() {
  const [rows, setRows] = useState(null)
  const [metric, setMetric] = useState('sleep_deprived_pct')
  const [hover, setHover] = useState(null)
  useEffect(() => { supabase.rpc('campus_burnout_heatmap', { p_days: 14 }).then(({ data }) => setRows(data || [])) }, [])

  const today = localDate()
  const days = Array.from({ length: 14 }, (_, i) => shiftDate(today, i - 13))
  const examFrom = shiftDate(today, -EXAM_WINDOW.fromDaysAgo), examTo = shiftDate(today, -EXAM_WINDOW.toDaysAgo)
  const inExam = (d) => d >= examFrom && d <= examTo
  const m = METRICS.find((x) => x.value === metric)

  const { cohorts, grid, campus } = useMemo(() => {
    const g = {}
    ;(rows || []).forEach((r) => { (g[r.cohort] ||= {})[r.day] = r })
    const c = Object.keys(g).sort((a, b) => (a === 'All students' ? -1 : b === 'All students' ? 1 : a.localeCompare(b)))
    const camp = days.map((d) => ({ day: d, ...(g['All students']?.[d] || {}) }))
    return { cohorts: c, grid: g, campus: camp }
  }, [rows]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows) return <Spinner />

  const camp = campus.filter((c) => c.n)
  const avgOf = (arr, k) => (arr.length ? arr.reduce((s, x) => s + Number(x[k] || 0), 0) / arr.length : 0)
  const examRows = camp.filter((c) => inExam(c.day)), normalRows = camp.filter((c) => !inExam(c.day))
  const peak = [...camp].sort((a, b) => b.headache_pct - a.headache_pct)[0]

  return (
    <div>
      <PageHeader eyebrow="Campus Counselor / HOD" title="Anonymous campus burnout heatmap">
        Batch-wide sleep deprivation and headache spikes, aggregated and anonymized, to help spread clustered deadlines.
      </PageHeader>

      {!camp.length ? <Card><EmptyState icon={Grid3x3} title="Not enough data yet">Cells appear once at least 3 students in a cohort have logged on the same day.</EmptyState></Card> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Sleep-deprived (exam week)" value={`${Math.round(avgOf(examRows, 'sleep_deprived_pct'))}%`} icon={Moon} tone="info" sub={`vs ${Math.round(avgOf(normalRows, 'sleep_deprived_pct'))}% other days`} />
            <Stat label="Headache spikes (exam week)" value={`${Math.round(avgOf(examRows, 'headache_pct'))}%`} icon={Activity} tone="danger" sub={`vs ${Math.round(avgOf(normalRows, 'headache_pct'))}% other days`} />
            <Stat label="Peak strain day" value={peak ? shortDay(peak.day) : '—'} icon={CalendarRange} tone="warn" sub={peak ? `${peak.headache_pct}% reported headaches` : ''} />
            <Stat label="Students in sample" value={Math.max(...camp.map((c) => c.n))} icon={ShieldCheck} tone="ok" sub="Opted-in, anonymized" />
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8" title="Burnout heatmap" icon={Grid3x3} subtitle={m.desc}
              action={<Tabs tabs={METRICS.map(({ value, label }) => ({ value, label }))} value={metric} onChange={setMetric} />}>
              <p className="mb-2 text-xs text-muted sm:hidden">Swipe sideways to see all 14 days →</p>
              <div className="overflow-x-auto scrollbar-thin">
                <div className="min-w-[640px]">
                  <div className="grid gap-1" style={{ gridTemplateColumns: `120px repeat(${days.length}, 1fr)` }}>
                    <div />
                    {days.map((d) => (
                      <div key={d} className={cx('rounded-t-md pb-1 pt-1 text-center text-[10px] leading-tight text-muted', inExam(d) && 'bg-warn-soft font-semibold text-warn')}>
                        {weekday(d).slice(0, 2)}<br />{d.slice(8)}
                      </div>
                    ))}
                    {cohorts.map((c) => (
                      <Row key={c} cohort={c} days={days} cells={grid[c]} m={m} inExam={inExam} setHover={setHover} />
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                    <div className="flex items-center gap-2">
                      <span>Low</span>
                      <div className="h-2.5 w-40 rounded-full" style={{ background: `linear-gradient(to right, color-mix(in oklab, ${m.color} 8%, var(--surface)), ${m.color})` }} />
                      <span>High</span>
                      <span className="ml-3 inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-line" /> suppressed (&lt;3 students)</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-warn-soft" /> {EXAM_WINDOW.label}</span>
                  </div>
                  <p className="mt-2 h-5 text-sm">{hover ? <><b>{hover.cohort}</b>, {weekday(hover.day)} {shortDay(hover.day)}: <b>{hover.v}{m.unit}</b> ({hover.n} students) · avg sleep {hover.sleep}h · avg pain {hover.pain}</> : <span className="text-muted">Hover a cell for details.</span>}</p>
                </div>
              </div>
            </Card>

            <div className="space-y-5 lg:col-span-4">
              <Card title="Recommendations" icon={Lightbulb} tone="warn">
                <ul className="space-y-2.5 text-sm">
                  {peak && <li>• Headache reports peaked on <b>{weekday(peak.day)} {shortDay(peak.day)}</b>. Check which deadlines and exams overlapped that day.</li>}
                  <li>• Sleep deprivation during {EXAM_WINDOW.label.toLowerCase()} was <b>{Math.round(avgOf(examRows, 'sleep_deprived_pct') - avgOf(normalRows, 'sleep_deprived_pct'))} points</b> higher. Avoid stacking more than one submission per day per batch.</li>
                  <li>• Schedule labs with heavy screen use away from exam days; allow low-glare settings.</li>
                  <li>• Promote the quiet rooms and the Wellness Cell before the next exam window.</li>
                </ul>
              </Card>
              <PrivacyNote>Only aggregated counts are visible. Cells with fewer than 3 students are hidden, and students can opt out in Privacy Controls.</PrivacyNote>
            </div>

            <Card className="lg:col-span-12" title="Campus-wide trend" icon={LineIcon} subtitle="All students · percentage of those who logged each day">
              <div className="mb-2 flex gap-4 text-xs font-semibold text-muted">
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: 'var(--c-sleep)' }} /> Sleep-deprived %</span>
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: 'var(--c-pain)' }} /> Headache %</span>
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={camp} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <ReferenceArea x1={examFrom} x2={examTo} fill="var(--warn-soft)" fillOpacity={0.8} label={{ value: EXAM_WINDOW.label, position: 'insideTop', fontSize: 11, fill: 'var(--warn)' }} />
                  <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} unit="%" />
                  <Tooltip labelFormatter={(d) => `${weekday(d)} ${shortDay(d)}`} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} />
                  <Line name="Sleep-deprived %" dataKey="sleep_deprived_pct" stroke="var(--c-sleep)" strokeWidth={2} dot={{ r: 3.5, strokeWidth: 0, fill: 'var(--c-sleep)' }} />
                  <Line name="Headache %" dataKey="headache_pct" stroke="var(--c-pain)" strokeWidth={2} dot={{ r: 3.5, strokeWidth: 0, fill: 'var(--c-pain)' }} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}

function Row({ cohort, days, cells = {}, m, inExam, setHover }) {
  return (
    <>
      <div className={cx('flex items-center pr-2 text-[13px]', cohort === 'All students' ? 'font-bold' : 'font-semibold text-muted')}>{cohort}</div>
      {days.map((d) => {
        const c = cells[d]
        if (!c) return <div key={d} className="h-9 rounded-md border border-dashed border-line" title="Suppressed: fewer than 3 students" />
        const v = Number(c[m.value])
        const pct = Math.round(8 + Math.min(1, v / m.max) * 92)
        return (
          <div key={d} tabIndex={0}
            onMouseEnter={() => setHover({ cohort, day: d, v, n: c.n, sleep: c.avg_sleep, pain: c.avg_pain })} onFocus={() => setHover({ cohort, day: d, v, n: c.n, sleep: c.avg_sleep, pain: c.avg_pain })}
            onMouseLeave={() => setHover(null)}
            className={cx('grid h-9 place-items-center rounded-md text-[10px] font-semibold outline-none transition hover:ring-2 hover:ring-ink/40 focus:ring-2 focus:ring-brand', inExam(d) && 'ring-1 ring-warn/40')}
            style={{ background: `color-mix(in oklab, ${m.color} ${pct}%, var(--surface))`, color: pct > 55 ? 'var(--surface)' : 'var(--ink)' }}>
            {Math.round(v)}
          </div>
        )
      })}
    </>
  )
}
