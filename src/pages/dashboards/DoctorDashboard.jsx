import { useEffect, useMemo, useState } from 'react'
import { Stethoscope, FileDown, Pill, AlertTriangle, Activity, Moon, LineChart, Users, NotebookPen, Sparkles, Zap } from 'lucide-react'
import { reliefLabel } from '../../components/student/AttackMode'
import { PageHeader, Card, Stat, Badge, Avatar, Button, EmptyState, Spinner, cx, toneClass } from '../../components/ui'
import TriggerCharts from '../../components/TriggerCharts'
import { useMyStudents } from '../../lib/useMyStudents'
import { useLiveAlerts } from '../../lib/useLiveAlerts'
import * as api from '../../lib/api'
import { localDate, shiftDate, shortDay, timeAgo } from '../../lib/date'
import { summarize, overuseLevel } from '../../lib/clinical'
import { heuristicTriggerWeights } from '../../lib/insights'
import { exportClinicalPdf } from '../../lib/pdf'
import { SYMPTOMS, statusInfo } from '../../lib/alerts'
import { riskLevel } from '../../lib/risk'
import { useAuth } from '../../context/AuthContext'
import CaseQueue from '../../components/doctor/CaseQueue'

function PatientInsights() {
  const { profile } = useAuth()
  const { students, loading } = useMyStudents()
  const { alerts } = useLiveAlerts()
  const patients = students.filter((s) => s.permissions?.habit_logs)
  const [allLogs, setAllLogs] = useState([])
  const [selected, setSelected] = useState(null)
  const [diary, setDiary] = useState([])
  const [attacks, setAttacks] = useState([])

  useEffect(() => {
    if (!patients.length) return
    const since = shiftDate(localDate(), -13)
    Promise.all(patients.map((p) => api.getLogs(p.student_id).catch(() => [])))
      .then((all) => setAllLogs(all.flat().filter((l) => l.log_date >= since)))
  }, [patients.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!selected && patients.length) setSelected(patients[0].student_id) }, [patients, selected])
  useEffect(() => {
    if (!selected) return
    const p = patients.find((x) => x.student_id === selected)
    if (p?.permissions?.diary) api.getDiary(selected).then((d) => setDiary(d.sort((a, b) => b.log_date.localeCompare(a.log_date)).slice(0, 10))).catch(() => setDiary([]))
    else setDiary([])
    const since = new Date(Date.now() - 30 * 864e5).toISOString()
    api.listAttacks(selected).then((a) => setAttacks(a.filter((x) => x.started_at >= since))).catch(() => setAttacks([]))
  }, [selected])

  const byPatient = useMemo(() => allLogs.reduce((m, l) => ((m[l.student_id] ||= []).push(l), m), {}), [allLogs])
  const patient = patients.find((p) => p.student_id === selected)
  const logs = (byPatient[selected] || []).filter((l) => l.sleep_hours != null)
  const s = summarize(logs)
  const mo = overuseLevel(s)
  const weights = heuristicTriggerWeights(logs)
  const alert = alerts[selected]?.is_active ? alerts[selected] : null

  if (loading) return <Spinner />
  return (
    <div>
      <PageHeader eyebrow="Doctor · Patient trends" title={`${profile.full_name}`}
        actions={patient && <Button icon={FileDown} size="lg" onClick={() => exportClinicalPdf({ patient, logs, doctorName: profile.full_name })}>Export 14-day PDF</Button>}>
        “No-aura” trigger correlation, medication-overuse screening and 1-click clinical reports for students who share their logs with you.
      </PageHeader>

      {!patients.length ? (
        <Card><EmptyState icon={Users} title="No patients sharing logs yet">Students appear here once they add you to their care circle and allow “Daily habit logs & trends”.</EmptyState></Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-3" title="Patients" icon={Users} bodyClass="px-2 pb-2">
            <div className="space-y-1">
              {patients.map((p) => {
                const pl = (byPatient[p.student_id] || []).filter((l) => l.sleep_hours != null)
                const ps = summarize(pl)
                const latest = pl[pl.length - 1]
                const o = overuseLevel(ps)
                return (
                  <button key={p.student_id} onClick={() => setSelected(p.student_id)}
                    className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer', selected === p.student_id ? 'bg-brand-soft' : 'hover:bg-surface-2')}>
                    <Avatar name={p.full_name} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.full_name}</span>
                      <span className="flex flex-wrap gap-1 pt-0.5">
                        {latest && <Badge tone={riskLevel(latest.risk_score).tone}>{latest.risk_score}%</Badge>}
                        {o.tone !== 'ok' && <Badge tone={o.tone} icon={Pill}>meds</Badge>}
                        {alerts[p.student_id]?.is_active && <Badge tone="danger">live</Badge>}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </Card>

          <div className="space-y-5 lg:col-span-9">
            {alert && (
              <div className={cx('flex items-start gap-3 rounded-2xl px-4 py-3 text-sm fade-up', toneClass(statusInfo(alert.status_type).tone))}>
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <p className="min-w-0 flex-1"><b>Live now: {alert.status_type}</b>{alert.message ? ` · “${alert.message}”` : ''} <span className="whitespace-nowrap text-xs opacity-80">· {timeAgo(alert.updated_at)}</span></p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Headache days" value={`${s.headacheDays}/${s.days}`} icon={Activity} tone="danger" sub={`${s.severeDays} severe (pain ≥ 7)`} />
              <Stat label="Average sleep" value={`${s.avgSleep.toFixed(1)}h`} icon={Moon} tone="info" sub={`${s.shortSleepDays} nights under 5h`} />
              <Stat label="Painkiller days" value={s.medDays} icon={Pill} tone={mo.tone} sub={`≈${s.projectedMedDaysMonth} days/month · ${s.totalDoses} doses`} />
              <Stat label="Aura reported" value={`${s.auraDays}/${s.headacheDays}`} icon={Sparkles} sub="headache days with aura" />
            </div>

            <div className={cx('flex items-start gap-3 rounded-2xl border p-4', mo.tone === 'ok' ? 'border-line' : mo.tone === 'danger' ? 'border-danger/50 bg-danger-soft/40' : 'border-warn/50 bg-warn-soft/40')}>
              <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', toneClass(mo.tone))}><Pill size={20} /></span>
              <div>
                <p className="font-semibold">Painkiller overuse check: {mo.label}</p>
                <p className="text-sm text-muted">{mo.text} Frequent use can cause medication-overuse (rebound) headache.</p>
              </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-5">
              <Card className="xl:col-span-3" title="“No-aura” trigger correlation" icon={LineChart} subtitle={`${patient?.full_name}: 14 days, shared time axis`}>
                <TriggerCharts logs={logs} height={110} />
              </Card>
              <div className="space-y-5 xl:col-span-2">
                <Card title="Trigger strength" icon={Stethoscope} subtitle="Average pain with vs without each trigger">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-muted"><th className="pb-2">Trigger</th><th className="pb-2 text-right">Days</th><th className="pb-2 text-right">With</th><th className="pb-2 text-right">Without</th></tr></thead>
                    <tbody>
                      {weights.map((w) => (
                        <tr key={w.key} className="border-t border-line">
                          <td className="py-2 font-semibold">{w.label}</td>
                          <td className="py-2 text-right tabular-nums">{w.daysWith}</td>
                          <td className={cx('py-2 text-right tabular-nums', w.lift > 1 && 'font-bold text-danger')}>{w.avgPainWith?.toFixed(1) ?? '—'}</td>
                          <td className="py-2 text-right tabular-nums text-muted">{w.avgPainWithout?.toFixed(1) ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
                <Card title="Symptoms reported">
                  <div className="flex flex-wrap gap-1.5">
                    {SYMPTOMS.map((x) => <Badge key={x.key} tone={s.symptomCounts[x.key] ? 'brand' : 'neutral'}>{x.label}: {s.symptomCounts[x.key] || 0}d</Badge>)}
                  </div>
                </Card>
              </div>
            </div>

            <Card title="Attack log" icon={Zap} tone="danger" subtitle="Recorded live in Attack Mode · last 30 days">
              {(() => {
                const done = attacks.filter((a) => a.ended_at)
                if (!attacks.length) return <p className="text-sm text-muted">No attacks recorded in Attack Mode yet.</p>
                const durs = done.map((a) => (new Date(a.ended_at) - new Date(a.started_at)) / 36e5)
                const helped = done.reduce((m, a) => (a.helped ? { ...m, [a.helped]: (m[a.helped] || 0) + 1 } : m), {})
                const top = Object.entries(helped).sort((a, b) => b[1] - a[1])[0]
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[['Attacks', attacks.length], ['Avg duration', durs.length ? `${(durs.reduce((x, y) => x + y, 0) / durs.length).toFixed(1)}h` : '—'],
                        ['Avg peak pain', `${(attacks.reduce((x, a) => x + a.peak_pain, 0) / attacks.length).toFixed(1)}/10`], ['Helped most', top ? (top[0] === 'nothing' ? 'Nothing' : reliefLabel(top[0])) : '—']].map(([l, v]) => (
                        <div key={l} className="rounded-xl bg-surface-2/70 p-3"><p className="text-xs font-semibold text-muted">{l}</p><p className="mt-1 truncate font-display text-lg font-bold">{v}</p></div>
                      ))}
                    </div>
                    <ul className="divide-y divide-line">
                      {attacks.slice(0, 5).map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                          <span className="font-semibold">{new Date(a.started_at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                          <span className="flex flex-wrap gap-1.5">
                            <Badge tone={a.peak_pain >= 7 ? 'danger' : 'warn'}>Peak {a.peak_pain}/10</Badge>
                            {a.ended_at ? <Badge>{((new Date(a.ended_at) - new Date(a.started_at)) / 36e5).toFixed(1)}h</Badge> : <Badge tone="danger">ongoing</Badge>}
                            {a.med_taken_at && <Badge tone="info" icon={Pill}>medicine at {Math.round((new Date(a.med_taken_at) - new Date(a.started_at)) / 60000)} min</Badge>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })()}
            </Card>

            <Card title="Private diary notes" icon={NotebookPen} subtitle={patient?.permissions?.diary ? 'Shared with you by the student' : 'Not shared'}>
              {patient?.permissions?.diary && diary.length
                ? <ul className="space-y-2">{diary.map((d) => <li key={d.id} className="rounded-xl bg-surface-2 px-3 py-2 text-sm"><b>{shortDay(d.log_date)}:</b> {d.note}</li>)}</ul>
                : <p className="text-sm text-muted">The student keeps their diary private. They can choose to share it in their Privacy Controls.</p>}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

export default function DoctorDashboard({ section = '' }) {
  const { profile } = useAuth()
  if (section === 'patients') return <PatientInsights />
  return (
    <div>
      <PageHeader eyebrow="Doctor" title={`Welcome, ${profile.full_name}`}>
        Review episode reports, confirm the AI’s severity estimate, and issue medical certificates that go straight to the student’s professors.
      </PageHeader>
      <CaseQueue />
    </div>
  )
}
