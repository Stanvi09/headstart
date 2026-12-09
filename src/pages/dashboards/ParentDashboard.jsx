import { useCallback, useEffect, useState } from 'react'
import { HeartHandshake, Moon, Activity, Droplets, UtensilsCrossed, TrendingDown, TrendingUp, Minus, AlertTriangle, BadgeCheck, MessageCircleHeart, CalendarCheck } from 'lucide-react'
import { PageHeader, Card, Avatar, EmptyState, Spinner, PrivacyNote, Badge, cx, toneClass } from '../../components/ui'
import { supabase } from '../../lib/supabaseClient'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import { timeAgo } from '../../lib/date'
import { useToast } from '../../context/ToastContext'

function Metric({ icon: Icon, label, now, prev, unit = '', better = 'lower', digits = 1 }) {
  const n = now == null ? null : Number(now), p = prev == null ? null : Number(prev)
  const diff = n != null && p != null ? n - p : 0
  const improving = better === 'lower' ? diff < 0 : diff > 0
  const Trend = Math.abs(diff) < 0.05 ? Minus : diff > 0 ? TrendingUp : TrendingDown
  const tone = Math.abs(diff) < 0.05 ? 'neutral' : improving ? 'ok' : 'warn'
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><Icon size={15} /> {label}</p>
      <p className="mt-2 font-display text-2xl font-semibold">{n == null ? '—' : n.toFixed(digits)}{unit}</p>
      <p className={cx('mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', toneClass(tone))}>
        <Trend size={12} /> {p == null ? 'no data last week' : `${Math.abs(diff).toFixed(digits)}${unit} vs last week`}
      </p>
    </div>
  )
}

function summaryText(name, w, l) {
  if (!w || !w.days_logged) return `${name} hasn’t logged this week. A gentle check-in call might help.`
  const parts = []
  if (w.avg_sleep < 6) parts.push('sleep has been short (often exam pressure)')
  if (w.severe_days > 0) parts.push(`${w.severe_days} severe headache day${w.severe_days > 1 ? 's' : ''}`)
  if (w.skipped_meal_days >= 3) parts.push('meals are being skipped')
  if (l && w.headache_days < l.headache_days) parts.push('fewer headache days than last week')
  return parts.length ? `This week: ${parts.join(', ')}.` : 'A steady week. Sleep, meals and headaches look under control.'
}

export default function ParentDashboard() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const { alerts } = useLiveAlerts((a) => a.status_type === 'Severe Pain' && toast.error('Severe-episode alert from your child'))
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('parent_weekly_digest')
    setRows(data || [])
  }, [])
  useEffect(() => { load() }, [load])
  if (!rows) return <Spinner />

  const kids = Object.values(rows.reduce((m, r) => {
    m[r.student_id] ||= { id: r.student_id, name: r.full_name }
    m[r.student_id][r.week] = r
    return m
  }, {}))

  return (
    <div>
      <PageHeader eyebrow="Parent / Guardian" title="Weekly wellness digest">
        A calm, high-level view of the week, with alerts only for severe episodes. No hourly tracking.
      </PageHeader>
      {!kids.length && <Card><EmptyState icon={HeartHandshake} title="Nothing shared yet">Your child can add your email to their care circle and turn on the weekly digest.</EmptyState></Card>}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {kids.map((k) => {
            const w = k.this_week, l = k.last_week
            const a = alerts[k.id]?.is_active ? alerts[k.id] : null
            const severeLive = a?.status_type === 'Severe Pain'
            return (
              <Card key={k.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={k.name} size={48} />
                  <div className="flex-1">
                    <p className="font-display text-2xl font-semibold">{k.name}</p>
                    <p className="flex items-center gap-1.5 text-sm text-muted"><CalendarCheck size={14} /> Logged {w?.days_logged || 0} of 7 days this week</p>
                  </div>
                  {w?.passes_approved > 0 && <Badge tone="info" icon={BadgeCheck}>{w.passes_approved} academic pass{w.passes_approved > 1 ? 'es' : ''} approved</Badge>}
                </div>
                {severeLive && (
                  <div className={cx('mt-4 flex items-start gap-3 rounded-xl p-4', toneClass('danger'))}>
                    <AlertTriangle size={20} className="mt-0.5 shrink-0" />
                    <div className="text-sm">
                      <p className="font-semibold">Severe episode reported {timeAgo(a.updated_at)}</p>
                      <p className="text-ink">{a.ack_name ? `${a.ack_name} has responded and is with them.` : 'Their care circle has been notified.'} A short, calm call or message can help.</p>
                    </div>
                  </div>
                )}
                <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[15px]">{summaryText(k.name.split(' ')[0], w, l)}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                  <Metric icon={Moon} label="Avg sleep" now={w?.avg_sleep} prev={l?.avg_sleep} unit="h" better="higher" />
                  <Metric icon={Activity} label="Headache days" now={w?.headache_days} prev={l?.headache_days} digits={0} />
                  <Metric icon={Droplets} label="Avg water" now={w?.avg_hydration} prev={l?.avg_hydration} unit="L" better="higher" />
                  <Metric icon={UtensilsCrossed} label="Skipped-meal days" now={w?.skipped_meal_days} prev={l?.skipped_meal_days} digits={0} />
                </div>
              </Card>
            )
          })}
        </div>
        <div className="space-y-5 lg:col-span-4">
          <Card title="Supporting without hovering" icon={MessageCircleHeart}>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>• Ask “how’s your week been?” rather than about specific numbers.</li>
              <li>• During exams, offer practical help: snacks, a water bottle, a call at a set time.</li>
              <li>• If severe days keep repeating, encourage a visit to the campus doctor.</li>
              <li>• Avoid daily check-ins about headaches; it can add stress.</li>
            </ul>
          </Card>
          <PrivacyNote>You see weekly averages and severe-episode alerts only, as chosen by your child.</PrivacyNote>
        </div>
      </div>
    </div>
  )
}
