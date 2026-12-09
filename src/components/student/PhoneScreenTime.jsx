import { useState } from 'react'
import { Smartphone, ChevronDown, Check } from 'lucide-react'
import { cx } from '../ui'
import { fmtMins } from '../../lib/date'

const QUICK = [1, 2, 3, 4, 5, 6, 8, 10]
const WHERE = [
  ['Android', 'Settings → Digital Wellbeing & parental controls. The big number at the top is today’s screen time.'],
  ['iPhone', 'Settings → Screen Time → See All App & Website Activity. Use the total for “Today”.'],
  ['Laptop', 'Add a rough estimate of laptop and other screen time on top of your phone’s number.'],
]

/**
 * Websites can't read a phone's own screen-time data, so the student copies today's total in.
 * HeadStart's own verified minutes are counted separately and the higher number is used.
 */
export default function PhoneScreenTime({ manualH = 0, autoMins = 0, onSave, saving }) {
  const [open, setOpen] = useState(!manualH)
  const [help, setHelp] = useState(false)
  const [custom, setCustom] = useState('')
  const save = (h) => { onSave(h); setOpen(false); setCustom('') }
  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface-2/60 p-3.5">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 text-left cursor-pointer" aria-expanded={open}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: 'color-mix(in oklab, var(--c-screen) 15%, transparent)', color: 'var(--c-screen)' }}><Smartphone size={17} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{manualH ? `Phone + other screens: ${manualH}h` : 'Add your phone’s screen time'}</span>
          <span className="block text-xs text-muted">{autoMins ? `${fmtMins(autoMins)} counted in HeadStart · we use the higher number` : 'HeadStart can’t read your phone’s screen time, so copy it in'}</span>
        </span>
        <ChevronDown size={16} className={cx('shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-3 space-y-3 fade-up">
          <div className="grid grid-cols-4 gap-1.5">
            {QUICK.map((h) => (
              <button key={h} onClick={() => save(h)} disabled={saving}
                className={cx('rounded-lg border py-2 text-sm font-bold transition cursor-pointer disabled:opacity-60',
                  manualH === h ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink hover:border-brand/50')}>
                {h}h
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); const v = Math.round(Number(custom) * 2) / 2; if (v > 0 && v <= 20) save(v) }} className="flex gap-2">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} inputMode="decimal" placeholder="Other, e.g. 6.5" aria-label="Hours of screen time today"
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-brand" />
            <button type="submit" disabled={saving || !custom} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink disabled:opacity-50 cursor-pointer"><Check size={15} /> Save</button>
          </form>
          <button onClick={() => setHelp((h) => !h)} className="text-xs font-semibold text-brand hover:underline cursor-pointer">{help ? 'Hide' : 'Where do I find this?'}</button>
          {help && (
            <ul className="space-y-2 text-xs leading-snug text-muted">
              {WHERE.map(([t, d]) => <li key={t}><b className="text-ink">{t}:</b> {d}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
