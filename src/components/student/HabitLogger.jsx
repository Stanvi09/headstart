import { forwardRef, useEffect, useRef, useState } from 'react'
import { Moon, MonitorSmartphone, Droplets, Coffee, Pill, Activity, Save, NotebookPen, Lock, UtensilsCrossed, ShieldCheck } from 'lucide-react'
import { Card, Slider, Stepper, Button, Tabs, cx } from '../ui'
import { SYMPTOMS } from '../../lib/alerts'
import { localDate, shiftDate, fmtMins } from '../../lib/date'

const painTone = (p) => (p >= 7 ? 'danger' : p >= 4 ? 'warn' : 'ok')
const painWord = (p) => ['None', 'Barely', 'Mild', 'Mild', 'Uncomfortable', 'Moderate', 'Distracting', 'Strong', 'Intense', 'Severe', 'Worst'][p]

const Tile = ({ children, className }) => <div className={cx('rounded-2xl bg-surface-2/70 p-4', className)}>{children}</div>

const HabitLogger = forwardRef(function HabitLogger({ date, setDate, draft, setDraft, savedLog, autoMins, diaryNote, onSave, saving }, ref) {
  const today = localDate()
  const started = useRef(null)
  const [note, setNote] = useState(diaryNote || '')
  useEffect(() => { setNote(diaryNote || '') }, [diaryNote, date])

  const set = (k) => (v) => { if (!started.current) started.current = Date.now(); setDraft((d) => ({ ...d, [k]: v })) }
  const autoH = Math.round((autoMins / 60) * 10) / 10
  const isLogged = savedLog && savedLog.sleep_hours != null

  const submit = () => {
    const secs = started.current ? Math.round((Date.now() - started.current) / 1000) : null
    started.current = null
    onSave(note, secs)
  }

  return (
    <div ref={ref} className="scroll-mt-24">
      <Card
        title="Daily check-in" icon={Activity}
        subtitle={isLogged ? `Saved at ${new Date(savedLog.logged_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Adjust anything and save again.` : 'About 30 seconds. Your risk updates live as you slide.'}
        action={<Tabs tabs={[{ value: today, label: 'Today' }, { value: shiftDate(today, -1), label: 'Yesterday' }]} value={date} onChange={setDate} />}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Tile>
            <Slider label="Sleep last night" icon={Moon} color="var(--c-sleep)" value={draft.sleep_hours} onChange={set('sleep_hours')} min={0} max={12} step={0.5} unit=" h"
              valueTone={draft.sleep_hours < 5 ? 'danger' : draft.sleep_hours < 7 ? 'warn' : 'ok'} />
          </Tile>
          <Tile>
            <Slider label="Water so far" icon={Droplets} color="var(--c-water)" value={draft.hydration_liters} onChange={set('hydration_liters')} min={0} max={4} step={0.25} unit=" L"
              valueTone={draft.hydration_liters < 1.5 ? 'warn' : 'ok'} />
          </Tile>
          <Tile>
            <Slider label="Total screen time" icon={MonitorSmartphone} color="var(--c-screen)" value={draft.screen_time_hours} onChange={set('screen_time_hours')} min={0} max={14} step={0.5} unit=" h"
              valueTone={Math.max(draft.screen_time_hours, autoH) > 4 ? 'danger' : 'brand'}
              note={autoMins > 0
                ? <span><ShieldCheck size={12} className="mr-1 inline align-[-2px] text-ok" /><b className="text-ink">{fmtMins(autoMins)}</b> verified in HeadStart. Add phone time; we use the higher value.</span>
                : 'All devices. Auto-tracking adds verified minutes.'} />
          </Tile>
          <Tile>
            <Slider label={`Pain now · ${painWord(draft.pain_level)}`} icon={Activity} color="var(--c-pain)" value={draft.pain_level} onChange={set('pain_level')} min={0} max={10} step={1} unit="/10"
              valueTone={painTone(draft.pain_level)} />
          </Tile>
          <Tile className="space-y-3">
            <Stepper label="Tea / coffee / energy" icon={Coffee} value={draft.caffeine_cups} onChange={set('caffeine_cups')} max={10} />
            <Stepper label="Painkillers taken" icon={Pill} value={draft.painkiller_count} onChange={set('painkiller_count')} max={8} />
          </Tile>
          <Tile>
            <span className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><UtensilsCrossed size={15} className="text-muted" /> Meals today</span>
            <div className="grid grid-cols-2 gap-2">
              {[[false, 'All on time'], [true, 'Skipped one']].map(([v, l]) => (
                <button key={l} type="button" onClick={() => set('skipped_meals')(v)} aria-pressed={draft.skipped_meals === v}
                  className={cx('rounded-xl border px-2 py-2.5 text-sm font-semibold transition cursor-pointer',
                    draft.skipped_meals === v ? (v ? 'border-warn bg-warn-soft text-warn' : 'border-ok bg-ok-soft text-ok') : 'border-line bg-surface text-muted hover:text-ink')}>
                  {l}
                </button>
              ))}
            </div>
          </Tile>
        </div>

        <div className="mt-4">
          <span className="text-sm font-semibold">Symptoms <span className="font-normal text-muted">(optional, helps your doctor)</span></span>
          <div className="mt-2 flex flex-wrap gap-2">
            {SYMPTOMS.map((s) => {
              const on = draft.symptoms.includes(s.key)
              return (
                <button key={s.key} type="button" aria-pressed={on}
                  onClick={() => set('symptoms')(on ? draft.symptoms.filter((x) => x !== s.key) : [...draft.symptoms, s.key])}
                  className={cx('rounded-full border px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer',
                    on ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:text-ink')}>{s.label}</button>
              )
            })}
          </div>
        </div>

        <div className="mt-4">
          <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold" htmlFor="diary">
            <NotebookPen size={15} className="text-muted" /> Private note
            <span className="inline-flex items-center gap-1 text-xs font-normal text-muted"><Lock size={11} /> only you, and your doctor if you allow it</span>
          </label>
          <textarea id="diary" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500}
            placeholder="Anything unusual? e.g. bright lab lights, late dinner, stressful viva…"
            className="mt-2 w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand-soft" />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted">Risk is calculated on the server, so it can’t be edited by hand.</span>
          <Button icon={Save} onClick={submit} loading={saving} size="lg">{isLogged ? 'Update check-in' : 'Save check-in'}</Button>
        </div>
      </Card>
    </div>
  )
})

export default HabitLogger
