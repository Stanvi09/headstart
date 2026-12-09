import { useEffect, useState } from 'react'
import { Lock, Eye, Unlock, Settings2, Droplets } from 'lucide-react'
import { useScreenTime } from '../context/ScreenTimeContext'
import { fmtMins } from '../lib/date'
import { Button } from './ui'

/** Full-screen lock when the daily screen limit is crossed. Always escapable: break, emergency unlock, or turn it off. */
export default function ScreenLock() {
  const st = useScreenTime()
  const [now, setNow] = useState(Date.now())
  const onBreak = st?.lock?.breakEndsAt > now
  useEffect(() => { if (!st?.locked) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [st?.locked])
  useEffect(() => { if (st?.locked && st.lock.breakEndsAt && st.lock.breakEndsAt <= now) st.finishLockBreak() }, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!st?.locked) return null
  const left = Math.max(0, Math.ceil((st.lock.breakEndsAt - now) / 1000))
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#0b0905] p-5 text-[#f0d7a6]" role="dialog" aria-modal="true" aria-label="Screen limit reached">
      <div className="w-full max-w-md text-center fade-up">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/10"><Lock size={28} /></span>
        <h2 className="mt-5 font-display text-[28px] font-bold leading-tight">Screen limit reached</h2>
        <p className="mt-2 text-[15px] text-[#c9ab7a]">
          You’ve used {fmtMins(st.todayMins)} today, over your {st.settings.dailyLimitHours}h limit. Long screen sessions are one of your biggest migraine triggers.
        </p>
        {onBreak ? (
          <div className="mt-8 rounded-3xl bg-white/5 p-6">
            <p className="text-sm font-semibold text-[#c9ab7a]">Eye & water break</p>
            <p className="mt-1 font-display text-[52px] font-bold leading-none tabular">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
            <ul className="mt-5 space-y-2 text-left text-sm text-[#c9ab7a]">
              <li className="flex gap-2"><Eye size={16} className="mt-0.5 shrink-0" /> Look out of a window or at something 6 m (20 ft) away.</li>
              <li className="flex gap-2"><Droplets size={16} className="mt-0.5 shrink-0" /> Drink a full glass of water and stretch your neck and shoulders.</li>
            </ul>
            <p className="mt-4 text-xs text-[#9b7d52]">HeadStart unlocks for 30 minutes when the break ends.</p>
          </div>
        ) : (
          <div className="mt-8 space-y-2.5">
            <Button size="lg" className="w-full !bg-[#e0a246] !text-[#1a1206]" icon={Eye} onClick={() => st.startLockBreak(15)}>Take a 15-minute break</Button>
            <Button size="lg" variant="outline" className="w-full !border-white/20 !bg-transparent !text-[#f0d7a6]" icon={Unlock} onClick={() => st.overrideLock(15)}>
              I need it now: unlock for 15 min
            </Button>
            <button onClick={() => st.setSettings({ lockOnLimit: false })}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#9b7d52] underline-offset-4 hover:text-[#f0d7a6] hover:underline cursor-pointer">
              <Settings2 size={14} /> Turn off the limit lock
            </button>
            {st.lock.overrides > 0 && <p className="text-xs text-[#9b7d52]">Emergency unlocks used today: {st.lock.overrides}</p>}
          </div>
        )}
        <p className="mt-8 text-xs text-[#9b7d52]">This lock applies to HeadStart only. To pause other apps too, use the device controls in Focus.</p>
      </div>
    </div>
  )
}
