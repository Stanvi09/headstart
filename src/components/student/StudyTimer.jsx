import { useEffect, useRef, useState } from 'react'
import { Timer, Play, Pause, RotateCcw, Eye } from 'lucide-react'
import { Card, Button, Toggle, cx } from '../ui'
import { useScreenTime } from '../../context/ScreenTimeContext'
import { fmtMins } from '../../lib/date'

const PRESETS = [{ l: '25 / 5', f: 25, b: 5 }, { l: '45 / 10', f: 45, b: 10 }, { l: '60 / 15', f: 60, b: 15 }]

export default function StudyTimer() {
  const st = useScreenTime()
  const [preset, setPreset] = useState(PRESETS[0])
  const [phase, setPhase] = useState('focus')
  const [left, setLeft] = useState(PRESETS[0].f * 60)
  const [running, setRunning] = useState(false)
  const [rule202020, setRule] = useState(true)
  const [eyeBreak, setEyeBreak] = useState(0)
  const [done, setDone] = useState(() => Number(sessionStorage.getItem('hs_focus_done') || 0))
  const elapsed = useRef(0)

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setEyeBreak((e) => (e > 0 ? e - 1 : 0))
      if (phase === 'focus') {
        elapsed.current += 1
        if (rule202020 && elapsed.current % (20 * 60) === 0) setEyeBreak(20)
      }
      setLeft((s) => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(t)
  }, [running, phase, rule202020])

  // phase transitions
  useEffect(() => {
    if (left > 0 || !running) return
    if (phase === 'focus') {
      const n = done + 1
      setDone(n); sessionStorage.setItem('hs_focus_done', n)
      st?.triggerGlow(`Focus block done (${preset.f} min). Take ${preset.b} minutes: drink water, stretch, and look out of a window.`)
      setPhase('break'); setLeft(preset.b * 60)
    } else {
      setPhase('focus'); setRunning(false); setLeft(preset.f * 60)
    }
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (p) => { setPreset(p); setPhase('focus'); setLeft(p.f * 60); setRunning(false); elapsed.current = 0 }
  const reset = () => pick(preset)
  const total = (phase === 'focus' ? preset.f : preset.b) * 60
  const pct = 1 - left / total
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0')
  const R = 54, C = 2 * Math.PI * R

  return (
    <Card title="Study timer" icon={Timer} subtitle="Paced focus blocks with eye-break and hydration nudges.">
      <div className="flex items-center gap-5">
        <div className="relative h-[132px] w-[132px] shrink-0">
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle cx="64" cy="64" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
            <circle cx="64" cy="64" r={R} fill="none" stroke={phase === 'focus' ? 'var(--brand)' : 'var(--ok)'} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="font-display text-3xl font-semibold tabular-nums">{mm}:{ss}</div>
              <div className={cx('text-[11px] font-bold uppercase tracking-wider', phase === 'focus' ? 'text-brand' : 'text-ok')}>{phase}</div>
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.l} onClick={() => pick(p)} className={cx('whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer', preset.l === p.l ? 'border-brand text-brand' : 'border-line text-muted')}>{p.l}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={running ? Pause : Play} onClick={() => setRunning((r) => !r)}>{running ? 'Pause' : 'Start'}</Button>
            <Button size="sm" variant="outline" icon={RotateCcw} onClick={reset}>Reset</Button>
          </div>
          <p className="text-xs text-muted">{done} block{done === 1 ? '' : 's'} today{st?.consent === 'granted' && <> · {fmtMins(st.continuousMins)} on screen without a break</>}</p>
        </div>
      </div>
      {eyeBreak > 0 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn fade-up">
          <Eye size={16} /> 20-20-20: look at something 20 ft away… {eyeBreak}s
        </div>
      )}
      <div className="mt-4 border-t border-line pt-4">
        <Toggle checked={rule202020} onChange={setRule} label="20-20-20 eye reminders" description="Every 20 min of focus, rest your eyes for 20 s" />
      </div>
    </Card>
  )
}
