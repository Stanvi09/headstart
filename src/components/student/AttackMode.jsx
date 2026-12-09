import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Zap, X, Pill, Check, Siren, Timer, StopCircle, Radio, Glasses, MessageCircle } from 'lucide-react'
import { WhatsAppAlert } from './HelpContacts'
import { Button, Slider, Toggle, cx } from '../ui'
import * as api from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { RED_FLAGS, EMERGENCY } from '../../data/campus'
import { timeAgo } from '../../lib/date'

export const RELIEF = [
  { key: 'dark_room', label: 'Dark, quiet room', hint: 'Lights off, curtains closed, phone face-down.' },
  { key: 'water', label: 'Sip water', hint: 'A full glass, in small sips if you feel sick.' },
  { key: 'rest', label: 'Lie down and rest your eyes', hint: 'Follow the breathing circle below.' },
  { key: 'cold_compress', label: 'Cold or warm compress', hint: 'Forehead or back of the neck, about 15 minutes.' },
  { key: 'snack', label: 'Light snack', hint: 'Crackers, banana or toast, especially if you skipped a meal.' },
  { key: 'caffeine', label: 'Small tea or coffee', hint: 'Only if it usually helps you, and not late in the evening.' },
]
export const reliefLabel = (k) => (k === 'medicine' ? 'Prescribed medicine' : RELIEF.find((r) => r.key === k)?.label || k)

const fmtElapsed = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`
}

function Breathing() {
  const [phase, setPhase] = useState('in')
  useEffect(() => { const t = setInterval(() => setPhase((p) => (p === 'in' ? 'out' : 'in')), phase === 'in' ? 4000 : 6000); return () => clearInterval(t) }, [phase])
  return (
    <div className="flex items-center gap-4">
      <div className="grid h-20 w-20 shrink-0 place-items-center">
        <div className="rounded-full bg-brand/30 transition-all ease-in-out"
          style={{ width: phase === 'in' ? 76 : 36, height: phase === 'in' ? 76 : 36, transitionDuration: phase === 'in' ? '4s' : '6s' }} />
      </div>
      <div>
        <p className="font-display text-lg font-semibold">Breathe {phase === 'in' ? 'in… 4 s' : 'out… 6 s'}</p>
        <p className="text-sm text-muted">Slow breathing can ease the tension that makes pain worse.</p>
      </div>
    </div>
  )
}

/**
 * Attack Mode: one tap when a migraine starts. Times the attack, alerts the care circle,
 * switches to the low-glare theme, guides relief, and records what helped (visible to the doctor).
 */
export default function AttackMode({ uid, attack, open, onClose, onChanged }) {
  const { setAmber } = useTheme()
  const { profile } = useAuth()
  const toast = useToast()
  const [pain, setPain] = useState(6)
  const [tell, setTell] = useState(true)
  const [dim, setDim] = useState(true)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [ending, setEnding] = useState(false)
  const [helped, setHelped] = useState('')
  const [notes, setNotes] = useState('')
  const [wa, setWa] = useState(false)
  const [waAuto, setWaAuto] = useState(true)

  useEffect(() => { if (!open || !attack) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [open, attack])
  useEffect(() => { if (attack) setPain(attack.peak_pain) }, [attack])
  useEffect(() => { if (!open) setEnding(false) }, [open])
  if (!open) return null

  const update = async (patch) => {
    try { await api.updateAttack(attack.id, patch); onChanged() } catch (e) { toast.error(api.friendly(e)) }
  }

  const start = async () => {
    setBusy(true)
    try {
      await api.startAttack(uid, pain)
      if (tell) await api.broadcastStatus(profile, 'Photophobia / Needs Quiet', `Migraine attack started (pain ${pain}/10).`)
    } catch (e) { setBusy(false); return toast.error(api.friendly(e)) }
    if (dim) setAmber(true)
    setBusy(false)
    if (waAuto) setWa(true)
    toast.info(tell ? 'Attack Mode on. Your care circle has been told.' : 'Attack Mode on.')
    onChanged()
  }

  const toggleRelief = (k) => update({ relief: attack.relief.includes(k) ? attack.relief.filter((x) => x !== k) : [...attack.relief, k] })
  const tookMed = () => update({ med_taken_at: 'now', relief: attack.relief.includes('medicine') ? attack.relief : [...attack.relief, 'medicine'] })

  const finish = async () => {
    setBusy(true)
    const ended = new Date()
    try {
      await api.updateAttack(attack.id, { ended_at: 'now', peak_pain: Math.max(pain, attack.peak_pain), helped: helped || null, notes: notes.trim() || null })
      await api.clearStatus(uid)
    } catch (e) { setBusy(false); return toast.error(api.friendly(e)) }
    setBusy(false)
    toast.success(`Attack logged: ${fmtElapsed(ended - new Date(attack.started_at))}. Rest well.`)
    setHelped(''); setNotes(''); onChanged(); onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-bg">
      <WhatsAppAlert open={wa} onClose={() => setWa(false)} uid={uid} name={profile?.full_name?.split(' ')[0] || 'me'}
        status="I’m having a migraine attack" detail={`pain ${pain}/10, I need a dark, quiet room`} />
      <div className="mx-auto flex min-h-full max-w-2xl flex-col px-5 pb-10 pt-5 sm:pt-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-danger-soft px-3 py-1.5 text-sm font-bold text-danger"><Zap size={16} /> Attack Mode</span>
          <button onClick={onClose} aria-label="Close attack mode" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink cursor-pointer"><X size={20} /></button>
        </div>

        {!attack ? (
          <div className="space-y-6 fade-up">
            <div>
              <h2 className="font-display text-[30px] font-bold leading-tight">Migraine starting?</h2>
              <p className="mt-1 text-muted">Starting Attack Mode times the attack, can tell your care circle, and walks you through what usually helps.</p>
            </div>
            <div className="rounded-2xl bg-surface p-5 shadow-card">
              <Slider label="How bad is it right now?" value={pain} onChange={setPain} min={1} max={10} unit="/10" color="var(--c-pain)" valueTone={pain >= 7 ? 'danger' : 'warn'} />
            </div>
            <div className="space-y-4 rounded-2xl bg-surface p-5 shadow-card">
              <Toggle checked={tell} onChange={setTell} label="Tell my care circle" description="Sends “Photophobia / Needs Quiet” to the people you allow" />
              <Toggle checked={dim} onChange={setDim} label="Switch to migraine-safe mode" description="Warm, low-glare colors" />
              <Toggle checked={waAuto} onChange={setWaAuto} label="Alert my WhatsApp contacts" description="Opens a ready-to-send message for family, friends or your doctor" />
            </div>
            <Button size="lg" variant="danger" icon={Zap} loading={busy} onClick={start} className="w-full">Start Attack Mode</Button>
          </div>
        ) : !ending ? (
          <div className="space-y-5 fade-up">
            <div className="rounded-3xl bg-surface p-6 text-center shadow-card">
              <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-muted"><Timer size={15} /> Attack in progress</p>
              <p className="mt-1 font-display text-[44px] font-bold leading-none tabular">{fmtElapsed(now - new Date(attack.started_at))}</p>
              <p className="mt-2 text-sm text-muted">Started {new Date(attack.started_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
            </div>
            <button onClick={() => setWa(true)} className="flex w-full items-center gap-3 rounded-2xl bg-[#25D366] px-4 py-3 text-left font-semibold text-white shadow-card cursor-pointer">
              <MessageCircle size={20} className="shrink-0" /><span className="flex-1">Alert family & friends on WhatsApp</span>
            </button>
            <div className="rounded-2xl bg-surface p-5 shadow-card">
              <Slider label="Pain right now" value={pain} onChange={(v) => { setPain(v); if (v > attack.peak_pain) update({ peak_pain: v }) }} min={0} max={10} unit="/10" color="var(--c-pain)" valueTone={pain >= 7 ? 'danger' : pain >= 4 ? 'warn' : 'ok'} />
            </div>
            <div className="rounded-2xl bg-surface p-5 shadow-card">
              <p className="mb-3 font-display text-lg font-semibold">Try these, tick what you’ve done</p>
              <div className="space-y-2">
                <button onClick={tookMed} disabled={!!attack.med_taken_at}
                  className={cx('flex w-full items-start gap-3 rounded-xl border p-3 text-left transition cursor-pointer disabled:cursor-default',
                    attack.med_taken_at ? 'border-ok/50 bg-ok-soft' : 'border-line hover:bg-surface-2')}>
                  <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg', attack.med_taken_at ? 'bg-ok text-white' : 'border border-line')}>{attack.med_taken_at ? <Check size={15} /> : <Pill size={14} className="text-muted" />}</span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{attack.med_taken_at ? `Medicine taken ${timeAgo(attack.med_taken_at)}` : 'I took my prescribed medicine'}</span>
                    <span className="block text-sm text-muted">{attack.med_taken_at ? 'Follow your prescription for when, or whether, to take another dose.' : 'Early treatment usually works best. Only take what your doctor prescribed.'}</span>
                  </span>
                </button>
                {RELIEF.map((r) => {
                  const on = attack.relief.includes(r.key)
                  return (
                    <button key={r.key} onClick={() => toggleRelief(r.key)}
                      className={cx('flex w-full items-start gap-3 rounded-xl border p-3 text-left transition cursor-pointer', on ? 'border-ok/50 bg-ok-soft' : 'border-line hover:bg-surface-2')}>
                      <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg', on ? 'bg-ok text-white' : 'border border-line')}>{on && <Check size={15} />}</span>
                      <span className="min-w-0"><span className="block font-semibold">{r.label}</span><span className="block text-sm text-muted">{r.hint}</span></span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="rounded-2xl bg-surface p-5 shadow-card"><Breathing /></div>
            <details className="rounded-2xl bg-danger-soft/60 p-5">
              <summary className="flex cursor-pointer items-center gap-2 font-semibold text-danger"><Siren size={17} /> Get urgent help if…</summary>
              <ul className="mt-3 space-y-1.5 text-sm">{RED_FLAGS.map((f) => <li key={f}>• {f}</li>)}</ul>
              <p className="mt-3 text-sm font-semibold">Ambulance {EMERGENCY.ambulance.phone} · Emergency {EMERGENCY.national.phone} · {EMERGENCY.campus.label} {EMERGENCY.campus.phone}</p>
            </details>
            <Button size="lg" icon={StopCircle} onClick={() => setEnding(true)} className="w-full">The attack is over</Button>
          </div>
        ) : (
          <div className="space-y-5 fade-up">
            <h2 className="font-display text-[28px] font-bold leading-tight">Glad it’s easing. What helped most?</h2>
            <p className="text-muted">This builds your personal relief plan and is shared with your doctor if you allow logs.</p>
            <div className="flex flex-wrap gap-2">
              {(attack.relief.length ? attack.relief : ['dark_room', 'rest', 'water', 'medicine']).map((k) => (
                <button key={k} onClick={() => setHelped(k)} aria-pressed={helped === k}
                  className={cx('rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer', helped === k ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-muted')}>
                  {reliefLabel(k)}
                </button>
              ))}
              <button onClick={() => setHelped('nothing')} aria-pressed={helped === 'nothing'}
                className={cx('rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer', helped === 'nothing' ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-muted')}>Nothing really</button>
            </div>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Optional: what might have triggered it?"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand" />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => setEnding(false)} className="sm:flex-1">Back</Button>
              <Button icon={Check} loading={busy} onClick={finish} className="sm:flex-1">Save & end attack</Button>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted"><Radio size={12} /> Your “Needs Quiet” status will be cleared. <Glasses size={12} /> Migraine-safe mode stays on until you switch it off.</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
