import { useEffect, useMemo, useState } from 'react'
import { Building2, UtensilsCrossed, Flame, Radio, HandHeart, BedDouble, Soup, Users } from 'lucide-react'
import { PageHeader, Card, Stat, Badge, Avatar, Button, EmptyState, Spinner, PrivacyNote, cx, toneClass } from '../../components/ui'
import * as api from '../../lib/api'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import { statusInfo } from '../../lib/alerts'
import { timeAgo } from '../../lib/date'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'

const hostelOf = (d) => (d?.split(' · ')[1] || d || 'Unassigned').split(',')[0]

export default function WardenDashboard() {
  const { profile } = useAuth()
  const toast = useToast()
  const [flags, setFlags] = useState(null)
  const [hostel, setHostel] = useState('all')
  const [actions, setActions] = useState({})
  const { alerts, acknowledge } = useLiveAlerts((a) => toast.info(`${a.student_name}: ${a.status_type}`))
  useEffect(() => api.watchFlagsForMe(profile.id, setFlags), [profile.id])
  const rows = useMemo(() => flags && flags.map((f) => {
    const a = alerts[f.student_id]?.is_active ? alerts[f.student_id] : null
    const fresh = f.latest_date && f.latest_date >= new Date(Date.now() - 2 * 864e5).toLocaleDateString('en-CA')
    return { ...f, latest_pain: fresh ? f.latest_pain : null, severe: fresh && f.severe,
      active_status: a?.status_type || null, status_message: a?.message || null, alert_id: a ? f.student_id : null, ack_name: a?.ack_name || null, status_updated: a?.updated_at }
  }), [flags, alerts])

  if (!rows) return <Spinner />
  const hostels = [...new Set(rows.map((r) => hostelOf(r.hostel)))]
  const flagOf = (r) => r.severe || r.skipped_streak >= 2 || r.active_status
  const list = rows.filter((r) => hostel === 'all' || hostelOf(r.hostel) === hostel)
    .sort((a, b) => Number(!!flagOf(b)) - Number(!!flagOf(a)) || (b.latest_pain || 0) - (a.latest_pain || 0))

  const ack = async (r) => {
    const e = await acknowledge(r.student_id)
    if (e) toast.error(api.friendly(e)); else toast.success(`${r.full_name.split(' ')[0]} will see that you're on it`)
  }
  const mark = (id, k) => setActions((a) => ({ ...a, [id]: { ...a[id], [k]: !a[id]?.[k] } }))

  return (
    <div>
      <PageHeader eyebrow="Hostel Warden" title="Hostel meal & care alerts"
        actions={hostels.length > 1 && (
          <select value={hostel} onChange={(e) => setHostel(e.target.value)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-semibold cursor-pointer">
            <option value="all">All hostels</option>{hostels.map((h) => <option key={h}>{h}</option>)}
          </select>
        )}>
        Students logging severe pain or skipping consecutive mess meals, so you can arrange quiet rest or send warm food and water, {profile.full_name.split(' ')[0]}.
      </PageHeader>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Severe pain today" value={rows.filter((r) => r.severe).length} icon={Flame} tone="danger" />
        <Stat label="Skipping meals (2+ days)" value={rows.filter((r) => r.skipped_streak >= 2).length} icon={UtensilsCrossed} tone="warn" />
        <Stat label="Live status alerts" value={rows.filter((r) => r.active_status).length} icon={Radio} tone="info" />
        <Stat label="Students in your care" value={rows.length} icon={Users} />
      </div>
      <Card title="Residents" icon={Building2} subtitle="Flagged residents first">
        <div className="mb-4"><PrivacyNote>You see meal and severe-pain flags only. No diaries, sleep or screen data.</PrivacyNote></div>
        {!list.length && <EmptyState icon={Users} title="No residents sharing with you">Students appear once they add you to their care circle.</EmptyState>}
        <div className="grid gap-3 xl:grid-cols-2">
          {list.map((r) => {
            const info = r.active_status && statusInfo(r.active_status)
            const flagged = flagOf(r)
            return (
              <div key={r.student_id} className={cx('rounded-xl border p-4', flagged ? 'border-warn/50' : 'border-line')}>
                <div className="flex items-center gap-3">
                  <Avatar name={r.full_name} tone={r.severe ? 'danger' : flagged ? 'warn' : 'ok'} />
                  <div className="min-w-[150px] flex-1">
                    <p className="truncate font-semibold">{r.full_name}</p>
                    <p className="truncate text-xs text-muted">{r.hostel}</p>
                  </div>
                  {!flagged && <Badge tone="ok">All good</Badge>}
                </div>
                {flagged && (
                  <>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {r.severe && <Badge tone="danger" icon={Flame}>Severe pain {r.latest_pain}/10</Badge>}
                      {r.skipped_streak >= 2 && <Badge tone="warn" icon={UtensilsCrossed}>Skipped meals {r.skipped_streak} days running</Badge>}
                      {info && <Badge tone={info.tone} icon={info.icon}>{r.active_status} · {timeAgo(r.status_updated)}</Badge>}
                    </div>
                    {r.status_message && <p className="mt-2 text-sm italic text-muted">“{r.status_message}”</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                      {[['rest', 'Quiet rest arranged', BedDouble], ['food', 'Warm food / water sent', Soup]].map(([k, l, I]) => (
                        <button key={k} onClick={() => mark(r.student_id, k)}
                          className={cx('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer',
                            actions[r.student_id]?.[k] ? cx('border-transparent', toneClass('ok')) : 'border-line text-muted hover:text-ink')}>
                          <I size={13} />{l}{actions[r.student_id]?.[k] ? ' ✓' : ''}
                        </button>
                      ))}
                      <span className="flex-1" />
                      {r.alert_id && (r.ack_name ? <span className="text-xs font-semibold text-ok">✓ {r.ack_name} responded</span>
                        : <Button size="sm" icon={HandHeart} onClick={() => ack(r)}>I'm on it</Button>)}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
