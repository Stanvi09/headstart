import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, Table2, Moon, Activity, Flame, Gauge, Zap, ChevronRight, History } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useScreenTime } from '../../context/ScreenTimeContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import { useRealtime } from '../../lib/useRealtime'
import { localDate, shiftDate, shortDay, weekday, timeAgo } from '../../lib/date'
import { computeRisk, topTip, riskLevel, effectiveScreenHours, PASS_PAIN, PASS_RISK } from '../../lib/risk'
import { Card, PageHeader, Badge, Stat, DashboardSkeleton, Button, cx } from '../../components/ui'
import TriggerCharts from '../../components/TriggerCharts'
import HabitLogger from '../../components/student/HabitLogger'
import HealthPassPanel from '../../components/student/HealthPassPanel'
import StatusBroadcast from '../../components/student/StatusBroadcast'
import StudyTimer from '../../components/student/StudyTimer'
import CareCircle from '../../components/student/CareCircle'
import PrivacyControls from '../../components/student/PrivacyControls'
import PatternInsight from '../../components/student/PatternInsight'
import SettingsCard from '../../components/student/SettingsCard'
import CampusHelp from '../CampusHelp'
import { RiskHero, RingsCard } from '../../components/student/TodayHero'
import AttackMode, { reliefLabel } from '../../components/student/AttackMode'
import MedSafety from '../../components/student/MedSafety'
import TonightPlan from '../../components/student/TonightPlan'
import RemindersCard from '../../components/student/RemindersCard'
import { ScreenControls, DeviceControls } from '../../components/student/ScreenControls'

const DEFAULT_DRAFT = { sleep_hours: 7, screen_time_hours: 2, hydration_liters: 1.5, skipped_meals: false, caffeine_cups: 1, pain_level: 0, painkiller_count: 0, symptoms: [] }
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)

export default function StudentDashboard({ section = '' }) {
  const { profile, setProfile } = useAuth()
  const st = useScreenTime()
  const toast = useToast()
  const uid = profile.id
  const today = localDate()
  const loggerRef = useRef(null)
  const navigate = useNavigate()
  const monthStart = today.slice(0, 8) + '01'
  const since = monthStart < shiftDate(today, -13) ? monthStart : shiftDate(today, -13)
  const [attacks, setAttacks] = useState([])
  const [attackOpen, setAttackOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  const [loading, setLoading] = useState(true)
  const [logs, setLogs] = useState([])
  const [passes, setPasses] = useState([])
  const [alert, setAlert] = useState(null)
  const [circle, setCircle] = useState([])
  const [diary, setDiary] = useState({})
  const [date, setDate] = useState(today)
  const [draft, setDraft] = useState(DEFAULT_DRAFT)
  const [saving, setSaving] = useState(false)

  const loadLogs = useCallback(async () => {
    const [{ data: l }, { data: d }] = await Promise.all([
      supabase.from('habit_logs').select('*').eq('student_id', uid).gte('log_date', since).order('log_date'),
      supabase.from('diary_entries').select('log_date, note').eq('student_id', uid).gte('log_date', shiftDate(today, -1)),
    ])
    setLogs(l || [])
    setDiary(Object.fromEntries((d || []).map((x) => [x.log_date, x.note])))
  }, [uid, today, since])
  const loadAttacks = useCallback(async () => {
    const { data } = await supabase.from('migraine_attacks').select('*').eq('student_id', uid).gte('started_at', new Date(Date.now() - 60 * 864e5).toISOString()).order('started_at', { ascending: false })
    setAttacks(data || [])
  }, [uid])
  const loadPasses = useCallback(async () => {
    const { data } = await supabase.from('health_passes').select('*').eq('student_id', uid).order('created_at', { ascending: false }).limit(10)
    setPasses(data || [])
  }, [uid])
  const loadAlert = useCallback(async () => {
    const { data } = await supabase.from('live_alerts').select('*').eq('student_id', uid).maybeSingle()
    setAlert(data)
  }, [uid])
  const loadCircle = useCallback(async () => {
    const { data } = await supabase.rpc('my_care_circle')
    setCircle(data || [])
  }, [])

  useEffect(() => {
    Promise.all([loadLogs(), loadPasses(), loadAlert(), loadCircle(), loadAttacks()]).then(() => setLoading(false))
  }, [loadLogs, loadPasses, loadAlert, loadCircle, loadAttacks])

  useRealtime('health_passes', (p) => {
    loadPasses()
    if (p.eventType === 'UPDATE' && p.new?.status === 'approved') toast.success(`Your Health Pass was approved by ${p.new.approver_name}`)
  }, { filter: `student_id=eq.${uid}` })
  useRealtime('live_alerts', (p) => { if (p.new) setAlert(p.new); else loadAlert() }, { filter: `student_id=eq.${uid}` })

  const byDate = useMemo(() => Object.fromEntries(logs.map((l) => [l.log_date, l])), [logs])
  const real = useMemo(() => logs.filter((l) => l.sleep_hours != null && l.log_date >= shiftDate(today, -13)), [logs, today])
  const chartLogs = useMemo(() => logs.filter((l) => l.log_date >= shiftDate(today, -13)), [logs, today])
  const monthLogs = logs.filter((l) => l.log_date >= monthStart)
  const activeAttack = attacks.find((a) => !a.ended_at)
  const lastMedAt = attacks.find((a) => a.med_taken_at)?.med_taken_at
  const savedLog = byDate[date]
  const autoMins = date === today ? Math.max(savedLog?.auto_tracked_screen_mins || 0, st?.todayMins || 0) : savedLog?.auto_tracked_screen_mins || 0

  useEffect(() => {
    const l = byDate[date]
    if (l && l.sleep_hours != null) {
      setDraft({
        sleep_hours: Number(l.sleep_hours), screen_time_hours: Number(l.screen_time_hours), hydration_liters: Number(l.hydration_liters ?? 1.5),
        skipped_meals: l.skipped_meals, caffeine_cups: l.caffeine_cups, pain_level: l.pain_level, painkiller_count: l.painkiller_count, symptoms: l.symptoms || [],
      })
    } else {
      setDraft({ ...DEFAULT_DRAFT, screen_time_hours: Math.round(((l?.auto_tracked_screen_mins || 0) / 60) * 2) / 2 })
    }
  }, [date, byDate])

  const prevTwo = [byDate[shiftDate(date, -1)], byDate[shiftDate(date, -2)]].filter((l) => l && l.sleep_hours != null)
  const live = computeRisk({ ...draft, auto_tracked_screen_mins: autoMins }, prevTwo)
  const tip = topTip(live.factors)
  const lastReal = [...real].reverse().find((l) => l.log_date >= shiftDate(today, -1))

  // weekly snapshot
  const week = real.filter((l) => l.log_date > shiftDate(today, -7))
  const prevWeek = real.filter((l) => l.log_date <= shiftDate(today, -7))
  let streak = 0
  for (let d = byDate[today]?.sleep_hours != null ? today : shiftDate(today, -1); byDate[d]?.sleep_hours != null; d = shiftDate(d, -1)) streak++
  const avgSleep = avg(week.map((l) => Number(l.sleep_hours)))
  const prevSleep = avg(prevWeek.map((l) => Number(l.sleep_hours)))
  const clearDays = week.filter((l) => l.pain_level < 4).length

  const save = async (note, secs) => {
    setSaving(true)
    const { data, error } = await supabase.from('habit_logs')
      .upsert({ student_id: uid, log_date: date, ...draft }, { onConflict: 'student_id,log_date' })
      .select().single()
    if (!error) {
      setLogs((ls) => (ls.some((l) => l.log_date === date) ? ls.map((l) => (l.log_date === date ? data : l)) : [...ls, data].sort((a, b) => a.log_date.localeCompare(b.log_date))))
      if (note.trim()) await supabase.from('diary_entries').upsert({ student_id: uid, log_date: date, note: note.trim() }, { onConflict: 'student_id,log_date' })
      else if (diary[date]) await supabase.from('diary_entries').delete().eq('student_id', uid).eq('log_date', date)
      setDiary((d) => ({ ...d, [date]: note.trim() || undefined }))
    }
    setSaving(false)
    if (error) return toast.error(error.message)
    st?.markLogged(date)
    toast.success(`Checked in${secs && secs < 120 ? ` in ${secs}s` : ''}. Risk is ${data.risk_score}% (${riskLevel(data.risk_score).label.toLowerCase()}).`)
    if (data.risk_score >= PASS_RISK && data.pain_level >= PASS_PAIN) toast.info('Your Verifiable Health Pass is unlocked.')
  }

  const quickAdd = async (field, delta) => {
    setAdding(true)
    const cur = Number(byDate[today]?.[field]) || 0
    const value = Math.round((cur + delta) * 100) / 100
    const { data, error } = await supabase.from('habit_logs').upsert({ student_id: uid, log_date: today, [field]: value }, { onConflict: 'student_id,log_date' }).select().single()
    setAdding(false)
    if (error) return toast.error(error.message)
    setLogs((ls) => (ls.some((l) => l.log_date === today) ? ls.map((l) => (l.log_date === today ? data : l)) : [...ls, data]))
    toast.success(field === 'hydration_liters' ? `Water today: ${value} L` : `Tea/coffee today: ${value}`)
  }

  const attackOverlay = <AttackMode uid={uid} attack={activeAttack} open={attackOpen} onClose={() => setAttackOpen(false)} onChanged={() => { loadAttacks(); loadAlert() }} />
  const attackBanner = activeAttack && (
    <button onClick={() => setAttackOpen(true)} className="flex w-full items-center gap-3 rounded-2xl bg-danger px-4 py-3 text-left text-white shadow-card fade-up cursor-pointer">
      <Zap size={18} className="shrink-0" />
      <span className="min-w-0 flex-1 text-sm font-semibold">Attack in progress since {new Date(activeAttack.started_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Tap to open Attack Mode.</span>
      <ChevronRight size={18} className="shrink-0" />
    </button>
  )

  if (loading) return <DashboardSkeleton />

  if (section === 'campus') return <CampusHelp />

  if (section === 'log') return (
    <div className="space-y-5">
      {attackOverlay}{attackBanner}
      <PageHeader eyebrow="Log" title="Daily check-in">Slide, tap, save. About 30 seconds. Log yesterday too if you missed it.</PageHeader>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <HabitLogger ref={loggerRef} date={date} setDate={setDate} draft={draft} setDraft={setDraft} savedLog={savedLog}
            autoMins={autoMins} diaryNote={diary[date]} onSave={save} saving={saving} />
        </div>
        <div className="space-y-5 xl:col-span-4">
          <Card title="Live risk" icon={Gauge} subtitle="Updates as you move the sliders">
            <div className="flex items-baseline gap-2"><span className="font-display text-[40px] font-bold leading-none tabular">{live.score}%</span><Badge tone={riskLevel(live.score).tone}>{riskLevel(live.score).label}</Badge></div>
            <ul className="mt-4 space-y-1.5">
              {live.factors.map((f) => (
                <li key={f.key} className={cx('flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[13px]', f.active ? 'bg-surface-2 font-semibold' : 'text-muted')}>
                  <span className="flex min-w-0 items-center gap-2"><span className={cx('h-2 w-2 shrink-0 rounded-full', f.active ? 'bg-danger' : 'bg-line')} /><span className="truncate">{f.label}</span></span>
                  <span className="tabular">+{f.points}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Having a migraine now?" icon={Zap} tone="danger" subtitle="Attack Mode times it, alerts your circle and guides relief.">
            <Button variant="danger" icon={Zap} className="w-full" onClick={() => setAttackOpen(true)}>{activeAttack ? 'Open Attack Mode' : 'Start Attack Mode'}</Button>
          </Card>
        </div>
      </div>
    </div>
  )

  if (section === 'focus') return (
    <div>
      <PageHeader eyebrow="Focus" title="Screen time & focus">Your screen budget, brightness, limit lock, focus timer and reminders, all in one place.</PageHeader>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <StudyTimer />
          <DeviceControls />
        </div>
        <div className="space-y-5 xl:col-span-5">
          <ScreenControls />
          <RemindersCard />
        </div>
      </div>
    </div>
  )

  if (section === 'care') return (
    <div>
      <PageHeader eyebrow="Care circle & privacy" title="Who sees what">You decide exactly who is in your circle and what each role can see. Changes apply instantly.</PageHeader>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-5">
          <CareCircle circle={circle} onChanged={loadCircle} />
          <SettingsCard profile={profile} onSaved={setProfile} part="profile" />
        </div>
        <div className="xl:col-span-7"><PrivacyControls profile={profile} circle={circle} onSaved={setProfile} /></div>
      </div>
    </div>
  )

  if (section === 'insights') return (
    <div>
      <PageHeader eyebrow="Trends" title="Your last 14 days">Pain spikes lined up against sleep, screen time and meals, with your personal trigger weights.</PageHeader>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Avg sleep (7 days)" value={avgSleep?.toFixed(1) ?? '—'} unit="h" color="var(--c-sleep)" icon={Moon}
          sub={prevSleep != null && avgSleep != null ? `${avgSleep >= prevSleep ? '▲' : '▼'} ${Math.abs(avgSleep - prevSleep).toFixed(1)}h vs previous week` : ''} trend={real.map((l) => Number(l.sleep_hours))} />
        <Stat label="Headache days (7 days)" value={week.length - clearDays} unit={`/ ${week.length}`} color="var(--c-pain)" icon={Activity} sub="Pain 4 or higher" trend={real.map((l) => l.pain_level)} />
        <Stat label="Avg risk (7 days)" value={avg(week.map((l) => l.risk_score))?.toFixed(0) ?? '—'} unit="%" tone="warn" icon={Gauge} sub="Server-calculated" trend={real.map((l) => l.risk_score)} />
        <Stat label="Check-in streak" value={streak} unit={streak === 1 ? 'day' : 'days'} tone="ok" icon={Flame} sub="Consecutive days logged" />
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-8" title="14-day trigger timeline" icon={LineChart} subtitle="Hover any day to see all values">
          <TriggerCharts logs={chartLogs} />
        </Card>
        <div className="xl:col-span-4"><PatternInsight logs={chartLogs} /></div>
        <Card className="xl:col-span-12" title="Attack history" icon={History} subtitle="From Attack Mode · last 60 days">
          {attacks.filter((a) => a.ended_at).length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {attacks.filter((a) => a.ended_at).map((a) => {
                const mins = Math.round((new Date(a.ended_at) - new Date(a.started_at)) / 60000)
                return (
                  <div key={a.id} className="rounded-2xl bg-surface-2/70 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{new Date(a.started_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <Badge tone={a.peak_pain >= 7 ? 'danger' : 'warn'}>Peak {a.peak_pain}/10</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted">{Math.floor(mins / 60)}h {mins % 60}m · {timeAgo(a.started_at)}</p>
                    {a.helped && <p className="mt-2 text-sm"><span className="text-muted">Helped most:</span> <b>{a.helped === 'nothing' ? 'Nothing really' : reliefLabel(a.helped)}</b></p>}
                    {a.notes && <p className="mt-1 text-sm italic text-muted">“{a.notes}”</p>}
                  </div>
                )
              })}
            </div>
          ) : <p className="text-sm text-muted">No attacks logged yet. Use “Migraine starting?” on Today when one begins.</p>}
        </Card>
        <Card className="xl:col-span-12" title="Check-in history" icon={Table2}>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs font-semibold text-muted">
                {['Day', 'Sleep', 'Screen', 'Water', 'Meals', 'Caffeine', 'Pain', 'Meds', 'Risk'].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2">{h}</th>)}
              </tr></thead>
              <tbody>
                {[...real].reverse().map((l) => (
                  <tr key={l.id} className="border-b border-line/60 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{weekday(l.log_date)} {shortDay(l.log_date)}</td>
                    <td className={cx('whitespace-nowrap px-3 py-2.5 tabular', l.sleep_hours < 5 && 'font-semibold text-danger')}>{l.sleep_hours} h</td>
                    <td className={cx('whitespace-nowrap px-3 py-2.5 tabular', effectiveScreenHours(l) > 4 && 'font-semibold text-danger')}>{effectiveScreenHours(l).toFixed(1)} h</td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular">{l.hydration_liters ?? '—'} L</td>
                    <td className="px-3 py-2.5">{l.skipped_meals ? <Badge tone="warn">skipped</Badge> : <span className="text-muted">ok</span>}</td>
                    <td className="px-3 py-2.5 tabular">{l.caffeine_cups}</td>
                    <td className="px-3 py-2.5 tabular">{l.pain_level}/10</td>
                    <td className="px-3 py-2.5 tabular">{l.painkiller_count}</td>
                    <td className="px-3 py-2.5"><Badge tone={riskLevel(l.risk_score).tone}>{l.risk_score}%</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )

  // Today
  const t = byDate[today]
  return (
    <div className="space-y-5">
      {attackOverlay}
      {attackBanner}
      <p className="text-[13px] font-semibold text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <RiskHero name={profile.full_name.split(' ')[0]} greeting={greeting()} score={t?.sleep_hours != null ? t.risk_score : live.score} factors={live.factors} tip={tip}
            isSaved={t?.sleep_hours != null}
            onLog={() => navigate('/dashboard/student/log')} onAttack={() => setAttackOpen(true)} />
        </div>
        <div className="xl:col-span-5">
          <RingsCard sleep={t?.sleep_hours != null ? Number(t.sleep_hours) : null}
            water={t?.hydration_liters != null ? Number(t.hydration_liters) : null} caffeine={t?.caffeine_cups || 0}
            screenMins={Math.max(autoMins, (t?.screen_time_hours || 0) * 60)} screenLimitH={st?.settings.dailyLimitHours || 4}
            onAdd={quickAdd} adding={adding} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Streak" value={streak} unit={streak === 1 ? 'day' : 'days'} tone="ok" icon={Flame} sub={t?.sleep_hours != null ? 'Logged today ✓' : 'Log today to keep it'} />
        <Stat label="Avg sleep · 7d" value={avgSleep?.toFixed(1) ?? '—'} unit="h" color="var(--c-sleep)" icon={Moon} trend={real.slice(-7).map((l) => Number(l.sleep_hours))} />
        <Stat label="Headache-free" value={clearDays} unit={`of ${week.length}`} color="var(--c-pain)" icon={Activity} trend={real.slice(-7).map((l) => 10 - l.pain_level)} />
        <Stat label="Avg risk · 7d" value={avg(week.map((l) => l.risk_score))?.toFixed(0) ?? '—'} unit="%" tone="warn" icon={Gauge} trend={real.slice(-7).map((l) => l.risk_score)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <TonightPlan uid={uid} date={today} log={t} />
        <MedSafety monthLogs={monthLogs} lastMedAt={lastMedAt} />
        <div className="lg:col-span-2 xl:col-span-1"><HealthPassPanel latest={lastReal} passes={passes} onChanged={loadPasses} /></div>
      </div>
      <StatusBroadcast uid={uid} alert={alert} circle={circle} privacy={profile.privacy_settings} onChanged={loadAlert} />
    </div>
  )
}
