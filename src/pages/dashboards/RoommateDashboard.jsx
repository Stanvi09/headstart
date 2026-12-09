import { Users, HandHeart, Smile, Phone } from 'lucide-react'
import { PageHeader, Card, Avatar, Button, EmptyState, PrivacyNote, cx, toneClass } from '../../components/ui'
import { useMyStudents } from '../../lib/useMyStudents'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import { statusInfo, STATUS_TYPES } from '../../lib/alerts'
import { timeAgo } from '../../lib/date'
import { useToast } from '../../context/ToastContext'
import RedFlags from '../../components/student/RedFlags'

const BORDER = { warn: 'border-warn', danger: 'border-danger', info: 'border-info', ok: 'border-ok' }

export default function RoommateDashboard() {
  const toast = useToast()
  const { students, byId, loading } = useMyStudents()
  const { alerts, acknowledge } = useLiveAlerts((a) => toast.info(`${byId[a.student_id]?.full_name?.split(' ')[0] || 'Your friend'} needs: ${a.status_type}`))
  const ack = async (sid) => { const e = await acknowledge(sid); if (e) toast.error(e.message); else toast.success('They’ll see that you’re on your way') }

  const sorted = [...students].sort((a, b) => Number(!!alerts[b.student_id]?.is_active) - Number(!!alerts[a.student_id]?.is_active))
  return (
    <div>
      <PageHeader eyebrow="Roommate / Peer Buddy" title="Roommate action cues">
        Color-coded live cards tell you exactly how to help, with no guesswork and no medical details.
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {!loading && !students.length && <Card><EmptyState icon={Users} title="No one has added you yet">When a friend adds your email to their HeadStart care circle, their live status shows up here.</EmptyState></Card>}
          {sorted.map((s) => {
            const a = alerts[s.student_id]?.is_active ? alerts[s.student_id] : null
            const info = a && statusInfo(a.status_type)
            return (
              <div key={s.student_id} className={cx('rounded-2xl border-2 bg-surface p-5 fade-up', a ? BORDER[info.tone] : 'border-line')}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={s.full_name} size={44} tone={a ? info.tone : 'ok'} />
                  <div className="flex-1">
                    <p className="text-lg font-semibold">{s.full_name}</p>
                    <p className="text-xs text-muted">{s.department_or_hostel}</p>
                  </div>
                  {a ? <span className="text-xs text-muted">{timeAgo(a.updated_at)}</span> : <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold', toneClass('ok'))}><Smile size={15} /> All good</span>}
                </div>
                {a && (
                  <div className={cx('mt-4 rounded-xl p-4', toneClass(info.tone))}>
                    <p className="flex items-center gap-2 text-lg font-semibold"><info.icon size={22} /> {a.status_type}</p>
                    <p className="mt-1 text-[15px] text-ink">{info.cue}</p>
                    {a.message && <p className="mt-2 text-sm italic text-ink/80">“{a.message}”</p>}
                    <div className="mt-3 flex items-center gap-3">
                      {a.ack_name
                        ? <span className="text-sm font-semibold">✓ {a.ack_name} is on it · {timeAgo(a.ack_at)}</span>
                        : <Button icon={HandHeart} onClick={() => ack(s.student_id)}>I'm on it</Button>}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="space-y-5 lg:col-span-4">
          <Card title="Cue legend">
            <ul className="space-y-2.5 text-sm">
              {STATUS_TYPES.map((s) => (
                <li key={s.type} className="flex gap-2.5">
                  <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', toneClass(s.tone))}><s.icon size={14} /></span>
                  <span><b>{s.type}</b><span className="block text-xs text-muted">{s.cue}</span></span>
                </li>
              ))}
            </ul>
          </Card>
          <RedFlags compact />
          <PrivacyNote>You only see live status your friend chooses to share. <Phone size={12} className="inline" /> When in doubt, call for help.</PrivacyNote>
        </div>
      </div>
    </div>
  )
}
