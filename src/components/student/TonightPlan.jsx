import { useEffect, useState } from 'react'
import { MoonStar, Check } from 'lucide-react'
import { Card, cx } from '../ui'

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') } catch { return {} } }

/** A short, personal checklist built from today's triggers. Ticks are remembered on this device. */
export default function TonightPlan({ uid, date, log }) {
  const key = `hs_plan_${uid}_${date}`
  const [done, setDone] = useState(() => read(key))
  useEffect(() => { setDone(read(key)) }, [key])
  const toggle = (id) => setDone((d) => { const n = { ...d, [id]: !d[id] }; try { localStorage.setItem(key, JSON.stringify(n)) } catch { /* ignore */ } return n })

  const l = log || {}
  const water = Number(l.hydration_liters ?? 0)
  const screen = Math.max(Number(l.screen_time_hours || 0), (l.auto_tracked_screen_mins || 0) / 60)
  const items = []
  if (l.sleep_hours == null || l.sleep_hours < 7) items.push({ id: 'bed', text: 'Lights out by 11 PM, aiming for 8 hours before a 7 AM alarm' })
  if (water < 2.5) items.push({ id: 'water', text: `Drink about ${(2.5 - water).toFixed(1)} L more before 9 PM` })
  if (screen > 3) items.push({ id: 'screen', text: 'Screens off 45 minutes before bed; use migraine-safe mode until then' })
  if (l.skipped_meals) items.push({ id: 'meal', text: 'Eat a proper dinner, and plan breakfast for tomorrow' })
  if ((l.caffeine_cups || 0) >= 3) items.push({ id: 'caffeine', text: 'No more tea or coffee today' })
  items.push({ id: 'bag', text: 'Pack a water bottle and a snack for tomorrow' })
  if ((l.pain_level || 0) >= 6) items.push({ id: 'pass', text: 'If a deadline is due, file an episode report today' })

  const count = items.filter((i) => done[i.id]).length
  return (
    <Card title="Tonight’s plan" icon={MoonStar} tone="info" subtitle="Built from today’s triggers"
      action={<span className="text-sm font-bold text-muted tabular">{count}/{items.length}</span>}>
      <div className="mb-3 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-ok transition-all" style={{ width: `${(count / items.length) * 100}%` }} /></div>
      <ul className="space-y-1.5">
        {items.map((i) => (
          <li key={i.id}>
            <button onClick={() => toggle(i.id)} aria-pressed={!!done[i.id]}
              className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-sm transition hover:bg-surface-2 cursor-pointer">
              <span className={cx('mt-px grid h-5 w-5 shrink-0 place-items-center rounded-md border', done[i.id] ? 'border-ok bg-ok text-white' : 'border-line')}>{done[i.id] && <Check size={13} />}</span>
              <span className={cx('leading-snug', done[i.id] && 'text-muted line-through')}>{i.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
