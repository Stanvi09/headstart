import { useState } from 'react'
import { MapPin, MoonStar, Stethoscope, Droplets, Clock } from 'lucide-react'
import { Card, Toggle, cx, Badge } from '../ui'
import { QUIET_ZONES, isOpenNow, fmtHours } from '../../data/campus'

const TYPES = [
  { v: 'all', l: 'All', icon: MapPin }, { v: 'quiet', l: 'Quiet rooms', icon: MoonStar },
  { v: 'clinic', l: 'Clinic & care', icon: Stethoscope }, { v: 'water', l: 'Hydration', icon: Droplets },
]
const ICON = { quiet: MoonStar, clinic: Stethoscope, water: Droplets }

export default function QuietZones() {
  const [type, setType] = useState('all')
  const [openOnly, setOpenOnly] = useState(false)
  const list = QUIET_ZONES.filter((z) => (type === 'all' || z.type === type) && (!openOnly || isOpenNow(z)))
    .sort((a, b) => Number(isOpenNow(b)) - Number(isOpenNow(a)))
  return (
    <Card title="Campus quiet-zone directory" icon={MapPin} subtitle="Dark, quiet places to rest, clinic hours and water points."
      action={<div className="w-44"><Toggle checked={openOnly} onChange={setOpenOnly} label="Open now" /></div>}>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {TYPES.map((t) => (
          <button key={t.v} onClick={() => setType(t.v)}
            className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold cursor-pointer',
              type === t.v ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:text-ink')}>
            <t.icon size={14} /> {t.l}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((z) => {
          const open = isOpenNow(z), Icon = ICON[z.type]
          return (
            <div key={z.id} className={cx('rounded-xl border border-line p-4', !open && 'opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface-2 text-brand"><Icon size={17} /></span>
                <Badge tone={open ? 'ok' : 'neutral'}>{open ? 'Open now' : 'Closed'}</Badge>
              </div>
              <p className="mt-3 font-semibold leading-snug">{z.name}</p>
              <p className="text-[13px] text-muted">{z.building}</p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Clock size={12} /> {fmtHours(z)} · {z.distance}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {z.features.map((f) => <span key={f} className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">{f}</span>)}
              </div>
            </div>
          )
        })}
        {!list.length && <p className="col-span-full py-6 text-center text-sm text-muted">Nothing open right now in this category.</p>}
      </div>
    </Card>
  )
}
