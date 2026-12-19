import { useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, Plus, Trash2, Bot, Send, PencilLine, Stethoscope, Siren, MessageSquareText, Loader2, Users } from 'lucide-react'
import { Card, Button, Slider, Input, Field, Badge, EmptyState, inputClass, cx } from '../ui'
import { AiReport, ITEM_TYPES, RedFlagWarning } from '../cases'
import { SYMPTOMS } from '../../lib/alerts'
import { RED_FLAGS } from '../../data/campus'
import { assessEpisode, ollamaStatus, OLLAMA_MODEL } from '../../lib/ollama'
import { localDate, shiftDate } from '../../lib/date'
import * as api from '../../lib/api'
import { useToast } from '../../context/ToastContext'

const painTone = (p) => (p >= 7 ? 'danger' : p >= 4 ? 'warn' : 'ok')
const localDateTime = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
const blankItem = (profId = '') => ({ id: api.newItemId(), course: '', type: 'assignment', title: '', due: shiftDate(localDate(), 1), professor_id: profId, professor_name: '' })
const Chip = ({ on, onClick, children, tone = 'brand' }) => (
  <button type="button" onClick={onClick} aria-pressed={on}
    className={cx('rounded-full border px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer',
      on ? (tone === 'danger' ? 'border-danger bg-danger-soft text-danger' : 'border-brand bg-brand-soft text-brand') : 'border-line text-muted hover:text-ink')}>
    {children}
  </button>
)

/**
 * Student files an episode: symptoms, schedule, pain points → Ollama estimate → send to doctor.
 * Also alerts parents / friends who are allowed "Episode alerts".
 */
export default function EpisodeReport({ profile, circle, logs, onSubmitted, onOpenCircle }) {
  const toast = useToast()
  const doctors = circle.filter((m) => m.role === 'doctor')
  const profs = circle.filter((m) => m.role === 'professor')
  const supporters = circle.filter((m) => ['parent', 'friend'].includes(m.role) && profile.privacy_settings?.[m.role]?.case_alerts)
  const [report, setReport] = useState(() => ({
    pain_level: 6, onset: localDateTime(new Date(Date.now() - 2 * 36e5)), duration_hours: 2,
    symptoms: [], red_flags: [], pain_points: '', notes: '',
  }))
  const [schedule, setSchedule] = useState(() => [blankItem(profs[0]?.member_id)])
  const [doctorId, setDoctorId] = useState(doctors[0]?.member_id || '')
  const [ai, setAi] = useState(null)
  const [busy, setBusy] = useState(null)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(null)
  const context = useMemo(() => api.weekContext(logs), [logs])

  useEffect(() => { ollamaStatus().then(setStatus) }, [])
  useEffect(() => { if (!doctorId && doctors[0]) setDoctorId(doctors[0].member_id) }, [doctors, doctorId])

  const set = (k) => (v) => { setReport((r) => ({ ...r, [k]: v })); setAi(null) }
  const toggle = (k, v) => set(k)(report[k].includes(v) ? report[k].filter((x) => x !== v) : [...report[k], v])
  const setItem = (id, k, v) => { setSchedule((s) => s.map((i) => (i.id === id ? { ...i, [k]: v } : i))); setAi(null) }

  const validate = () => {
    const e = {}
    if (!doctorId) e.doctor = 'Add a doctor to your care circle first.'
    if (!report.pain_points.trim()) e.pain_points = 'Tell your doctor what’s hardest right now.'
    schedule.forEach((i) => {
      if (!i.course.trim() || !i.title.trim() || !i.due) e[`item_${i.id}`] = 'Fill in the course, what’s due and the date, or remove this row.'
      if (i.professor_id === '' && !i.professor_name.trim()) e[`item_${i.id}`] = 'Pick the professor, or type their name if they aren’t on HeadStart.'
    })
    setErrors(e)
    return !Object.keys(e).length
  }

  const payload = () => ({
    ...report, pain_points: report.pain_points.trim(), notes: report.notes.trim(),
    onset: new Date(report.onset).toISOString(), duration_hours: Number(report.duration_hours) || 0,
  })
  const items = () => schedule.map((i) => ({ ...i, professor_id: i.professor_id === 'none' ? null : i.professor_id, professor_name: i.professor_id === 'none' ? i.professor_name.trim() : null }))

  const analyse = async () => {
    if (!validate()) return toast.error('A few fields need attention.')
    setBusy('ai')
    const res = await assessEpisode({ ...payload(), schedule: items(), context })
    setBusy(null)
    setAi(res)
    if (res.source !== 'ollama') toast.info('Ollama wasn’t available, so the rule engine estimated severity.')
  }

  const send = async () => {
    setBusy('send')
    try {
      await api.submitCase(profile, { report: payload(), schedule: items(), ai, doctorId, context })
    } catch (e) { setBusy(null); return toast.error(api.friendly(e)) }
    setBusy(null)
    const doc = doctors.find((d) => d.member_id === doctorId)
    toast.success(`Sent to ${doc?.full_name}.${supporters.length ? ` ${supporters.map((s) => s.full_name.split(' ')[0]).join(' and ')} ${supporters.length > 1 ? 'have' : 'has'} been alerted.` : ''}`)
    onSubmitted?.()
  }

  if (!doctors.length) return (
    <Card title="Add your doctor first" icon={Stethoscope}>
      <EmptyState icon={Users} title="No doctor in your care circle">Reports go to a doctor you choose. Add your campus doctor by their HeadStart email, then come back.</EmptyState>
      <div className="mt-2 text-center"><Button icon={Users} onClick={onOpenCircle}>Open care circle</Button></div>
    </Card>
  )

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      <div className="space-y-5 xl:col-span-7">
        <Card title="How you feel" icon={Activity} subtitle="Your doctor sees this. Professors never do.">
          <div className="space-y-5">
            <Slider label="Pain right now" value={report.pain_level} onChange={set('pain_level')} unit="/10" valueTone={painTone(report.pain_level)} color="var(--c-pain)" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="When did it start?" htmlFor="onset">
                <Input id="onset" type="datetime-local" value={report.onset} max={localDateTime(new Date())} onChange={(e) => set('onset')(e.target.value)} />
              </Field>
              <Field label="How long has it lasted? (hours)" htmlFor="dur">
                <Input id="dur" type="number" min={0} max={240} step={0.5} value={report.duration_hours} onChange={(e) => set('duration_hours')(e.target.value)} />
              </Field>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Symptoms</p>
              <div className="flex flex-wrap gap-2">
                {SYMPTOMS.map((s) => <Chip key={s.key} on={report.symptoms.includes(s.key)} onClick={() => toggle('symptoms', s.key)}>{s.label}</Chip>)}
              </div>
            </div>
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Siren size={15} className="text-danger" /> Any of these? <span className="font-normal text-muted">(tick only if true)</span></p>
              <div className="flex flex-wrap gap-2">
                {RED_FLAGS.map((f) => <Chip key={f} tone="danger" on={report.red_flags.includes(f)} onClick={() => toggle('red_flags', f)}>{f}</Chip>)}
              </div>
              {report.red_flags.length > 0 && <RedFlagWarning className="mt-3" />}
            </div>
            <Field label="What’s hardest right now? (pain points)" htmlFor="pp" error={errors.pain_points}
              hint="e.g. Can’t look at a screen, throbbing behind left eye, vomited twice, couldn’t sleep">
              <textarea id="pp" rows={3} value={report.pain_points} onChange={(e) => set('pain_points')(e.target.value)} className={cx(inputClass, 'h-auto py-2.5')} />
            </Field>
            <Field label="Anything else for the doctor? (optional)" htmlFor="notes" hint="Medicine you’ve taken, what helped, what set it off">
              <textarea id="notes" rows={2} value={report.notes} onChange={(e) => set('notes')(e.target.value)} className={cx(inputClass, 'h-auto py-2.5')} />
            </Field>
          </div>
        </Card>

        <Card title="Your schedule" icon={CalendarDays} subtitle="Deadlines, exams or labs this episode affects. Each professor sees only their own items, after the doctor certifies."
          action={<Button size="sm" variant="outline" icon={Plus} onClick={() => setSchedule((s) => [...s, blankItem(profs[0]?.member_id)])}>Add</Button>}>
          <div className="space-y-3">
            {!schedule.length && <p className="text-sm text-muted">Nothing affected. You can still send the report; you’ll get a certificate without deadline requests.</p>}
            {schedule.map((i) => (
              <div key={i.id} className="rounded-2xl border border-line p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_150px]">
                  <Input value={i.course} onChange={(e) => setItem(i.id, 'course', e.target.value)} placeholder="Course (e.g. CS301 DBMS)" aria-label="Course" />
                  <select value={i.type} onChange={(e) => setItem(i.id, 'type', e.target.value)} className={cx(inputClass, 'cursor-pointer')} aria-label="Type">
                    {ITEM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                  <Input value={i.title} onChange={(e) => setItem(i.id, 'title', e.target.value)} placeholder="What’s due (e.g. Mini-project submission)" aria-label="What is due" />
                  <Input type="date" value={i.due} onChange={(e) => setItem(i.id, 'due', e.target.value)} aria-label="Due date" />
                  <select value={i.professor_id} onChange={(e) => setItem(i.id, 'professor_id', e.target.value)} className={cx(inputClass, 'cursor-pointer')} aria-label="Professor">
                    <option value="">Professor…</option>
                    {profs.map((p) => <option key={p.member_id} value={p.member_id}>{p.full_name}</option>)}
                    <option value="none">Not on HeadStart</option>
                  </select>
                  <div className="flex gap-2">
                    {i.professor_id === 'none' && <Input value={i.professor_name} onChange={(e) => setItem(i.id, 'professor_name', e.target.value)} placeholder="Their name" aria-label="Professor name" />}
                    <Button variant="ghost" icon={Trash2} aria-label="Remove item" className="ml-auto" onClick={() => setSchedule((s) => s.filter((x) => x.id !== i.id))} />
                  </div>
                </div>
                {errors[`item_${i.id}`] && <p className="mt-2 text-[13px] font-medium text-danger">{errors[`item_${i.id}`]}</p>}
              </div>
            ))}
            {!profs.length && <p className="text-xs text-muted">Tip: add your professors to your care circle so they get the certificate in HeadStart. Otherwise pick “Not on HeadStart” and share the certificate PDF.</p>}
          </div>
        </Card>
      </div>

      <div className="space-y-5 xl:col-span-5">
        <Card title="Send to" icon={Stethoscope}>
          <Field label="Reviewing doctor" htmlFor="doc" error={errors.doctor}>
            <select id="doc" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={cx(inputClass, 'cursor-pointer')}>
              {doctors.map((d) => <option key={d.member_id} value={d.member_id}>{d.full_name}</option>)}
            </select>
          </Field>
          <p className="mt-3 text-sm text-muted">
            {supporters.length ? <>When you send, <b className="text-ink">{supporters.map((s) => s.full_name).join(', ')}</b> get an alert with the severity and how to help.</>
              : 'No parent or friend will be alerted. Add one in your care circle and turn on Episode alerts.'}
          </p>
          <p className="mt-2 text-xs text-muted">
            Your last 7 days of check-ins are attached as context: {context.days_logged} days logged{context.avg_sleep != null ? `, avg sleep ${context.avg_sleep}h` : ''}.
          </p>
        </Card>

        <Card title="AI severity report" icon={Bot} tone="info"
          subtitle={status?.ok ? `Runs on your local Ollama (${OLLAMA_MODEL}).` : status ? `${status.reason}. The rule engine will be used instead.` : 'Checking Ollama…'}>
          {!ai ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">The model reads your report, schedule and recent check-ins, estimates severity, and writes a short summary for your doctor. Your doctor confirms or changes it.</p>
              <Button size="lg" icon={busy === 'ai' ? undefined : Bot} loading={busy === 'ai'} onClick={analyse} className="w-full">
                {busy === 'ai' ? 'Analysing…' : 'Analyse my report'}
              </Button>
              {busy === 'ai' && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Local models can take up to a minute.</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <AiReport ai={ai} />
              <p className="flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm"><MessageSquareText size={15} className="mt-0.5 shrink-0 text-muted" />{ai.advice}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="lg" icon={Send} loading={busy === 'send'} onClick={send} className="flex-1">Send to doctor</Button>
                <Button size="lg" variant="outline" icon={PencilLine} onClick={() => setAi(null)}>Edit</Button>
              </div>
            </div>
          )}
        </Card>
        {report.red_flags.length > 0 && <Badge tone="danger">Marked urgent for your doctor</Badge>}
      </div>
    </div>
  )
}
