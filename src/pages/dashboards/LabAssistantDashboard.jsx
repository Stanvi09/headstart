import { useEffect, useState } from 'react'
import { FlaskConical, SunDim, Coffee, Clock, HandHeart, Users, EyeOff, BadgeCheck } from 'lucide-react'
import { PageHeader, Card, Stat, Badge, Avatar, Button, EmptyState, PrivacyNote, cx, toneClass } from '../../components/ui'
import PassQueue from '../../components/PassQueue'
import { useMyStudents } from '../../lib/useMyStudents'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import { statusInfo } from '../../lib/alerts'
import { timeAgo, timeLeft } from '../../lib/date'
import { supabase } from '../../lib/supabaseClient'
import { useRealtime } from '../../lib/useRealtime'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'

const ACCOMMODATIONS = [
  { key: 'dim', label: 'Dimmed lights', icon: SunDim },
  { key: 'break', label: 'Short break', icon: Coffee },
  { key: 'time', label: '+15 min lab time', icon: Clock },
]

export default function LabAssistantDashboard() {
  const { profile } = useAuth()
  const toast = useToast()
  const { students, byId } = useMyStudents()
  const { alerts, acknowledge } = useLiveAlerts((a) => toast.info(`${byId[a.student_id]?.full_name || 'A student'}: ${a.status_type}`))
  const [labPasses, setLabPasses] = useState({})
  const [done, setDone] = useState({})

  const loadPasses = async () => {
    const { data } = await supabase.from('health_passes').select('student_id, expires_at').eq('target_role', 'lab_assistant').eq('status', 'approved').gt('expires_at', new Date().toISOString())
    setLabPasses(Object.fromEntries((data || []).map((p) => [p.student_id, p])))
  }
  useEffect(() => { loadPasses() }, [])
  useRealtime('health_passes', loadPasses)

  const rows = students.map((s) => ({ ...s, alert: alerts[s.student_id]?.is_active ? alerts[s.student_id] : null, pass: labPasses[s.student_id] }))
    .sort((a, b) => Number(!!b.alert) - Number(!!a.alert) || Number(!!b.pass) - Number(!!a.pass))
  const flagged = rows.filter((r) => r.alert || r.pass)

  const ack = async (id) => { const e = await acknowledge(id); if (e) toast.error(e.message); else toast.success('Student notified that you’re on it') }
  const toggle = (sid, k) => setDone((d) => ({ ...d, [sid]: { ...d[sid], [k]: !d[sid]?.[k] } }))

  return (
    <div>
      <PageHeader eyebrow="Lab Assistant" title={`Live lab class list`}>
        Students currently sensitive to light or screens appear at the top. Updates arrive in real time, {profile.full_name.split(' ')[0]}.
      </PageHeader>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Need attention now" value={rows.filter((r) => r.alert).length} icon={EyeOff} tone="danger" />
        <Stat label="Active lab passes" value={Object.keys(labPasses).length} icon={BadgeCheck} tone="ok" />
        <Stat label="Students sharing with you" value={students.length} icon={Users} />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7" title="Class list" icon={FlaskConical} subtitle={`${flagged.length} flagged · ${students.length - flagged.length} fine`}>
          <div className="mb-4"><PrivacyNote>You see live status and lab passes only, never pain diaries or habit logs.</PrivacyNote></div>
          {!rows.length && <EmptyState icon={Users} title="No students yet">Students appear here once they add you to their care circle.</EmptyState>}
          <div className="space-y-2.5">
            {rows.map((r) => {
              const info = r.alert && statusInfo(r.alert.status_type)
              return (
                <div key={r.student_id} className={cx('rounded-xl border p-3.5', r.alert ? 'border-warn/50' : 'border-line')}>
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar name={r.full_name} tone={r.alert ? info.tone : 'neutral'} />
                    <div className="min-w-[150px] flex-1">
                      <p className="truncate font-semibold">{r.full_name}</p>
                      <p className="text-xs text-muted">{r.department_or_hostel}</p>
                    </div>
                    {r.alert ? <Badge tone={info.tone} icon={info.icon}>{r.alert.status_type}</Badge> : <Badge tone="ok">No issues</Badge>}
                    {r.pass && <Badge tone="info" icon={BadgeCheck}>Lab pass · {timeLeft(r.pass.expires_at)}</Badge>}
                  </div>
                  {(r.alert || r.pass) && (
                    <div className="mt-3 border-t border-line pt-3">
                      {r.alert && <p className="text-sm"><b>Suggested:</b> {info.lab}{r.alert.message && <span className="text-muted"> · “{r.alert.message}” ({timeAgo(r.alert.updated_at)})</span>}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {ACCOMMODATIONS.map((a) => (
                          <button key={a.key} onClick={() => toggle(r.student_id, a.key)}
                            className={cx('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer',
                              done[r.student_id]?.[a.key] ? cx('border-transparent', toneClass('ok')) : 'border-line text-muted hover:text-ink')}>
                            <a.icon size={13} /> {a.label}{done[r.student_id]?.[a.key] ? ' ✓' : ''}
                          </button>
                        ))}
                        <span className="flex-1" />
                        {r.alert && (r.alert.ack_name
                          ? <span className="text-xs font-semibold text-ok">✓ {r.alert.ack_name} responded</span>
                          : <Button size="sm" icon={HandHeart} onClick={() => ack(r.alert.id)}>I'm on it</Button>)}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Card>
        <div className="lg:col-span-5"><PassQueue targetRole="lab_assistant" byId={byId} title="Lab pass requests" /></div>
      </div>
    </div>
  )
}
