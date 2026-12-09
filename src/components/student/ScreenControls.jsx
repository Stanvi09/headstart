import { SunDim, Bell, Lock, Smartphone } from 'lucide-react'
import { Card, Slider, Toggle, cx } from '../ui'
import { useScreenTime } from '../../context/ScreenTimeContext'
import { fmtMins } from '../../lib/date'
import { useState } from 'react'

export function ScreenControls() {
  const st = useScreenTime()
  const s = st.settings
  const pct = Math.min(100, (st.usedMins / st.limitMins) * 100)
  return (
    <Card title="Screen controls" icon={SunDim} tone="warn" subtitle="Brightness, limit alerts and the limit lock for HeadStart">
      <div className="rounded-2xl bg-surface-2/70 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-muted">Screen time today</span>
          <span className="font-display text-xl font-bold tabular">{fmtMins(st.usedMins)} <span className="text-sm font-medium text-muted">/ {s.dailyLimitHours}h</span></span>
        </div>
        <p className="mt-0.5 text-xs text-muted">{fmtMins(st.todayMins)} counted in HeadStart{st.manualMins ? ` · ${fmtMins(st.manualMins)} entered from your phone` : ' · add your phone’s total on Today'}</p>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface">
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--c-pain)' : pct >= 75 ? 'var(--c-screen)' : 'var(--c-water)' }} />
        </div>
      </div>
      <div className="mt-5 space-y-5">
        <Slider label="Daily screen limit" value={s.dailyLimitHours} onChange={(v) => st.setSettings({ dailyLimitHours: v })} min={1} max={10} step={0.5} unit=" h" color="var(--c-screen)" />
        <div>
          <Slider label="Brightness reduction" icon={SunDim} value={s.dimLevel} onChange={(v) => st.setSettings({ dimLevel: v })} min={0} max={60} step={5} unit="%" />
          <p className="mt-1.5 text-xs text-muted">{st.autoLevel > s.dimLevel ? `Auto-dim is currently at ${Math.round(st.autoLevel)}%.` : 'Dims everything in HeadStart.'} Your device’s own brightness is set in its settings (guide below).</p>
        </div>
        <Toggle checked={s.autoDim} onChange={(v) => st.setSettings({ autoDim: v })} label="Auto-dim as I use my budget" description="Starts at 50% of your limit and gets dimmer after 9 PM" />
        <Toggle checked={s.warmFilter} onChange={(v) => st.setSettings({ warmFilter: v })} label="Warm night filter" description="Cuts blue light inside HeadStart" />
        <div className="border-t border-line pt-5"><Toggle checked={s.limitAlerts} onChange={(v) => st.setSettings({ limitAlerts: v })} label="Screen-limit alerts" description="At 45 min left, at the limit, then every 30 min over" /></div>
        <Toggle checked={s.lockOnLimit} onChange={(v) => st.setSettings({ lockOnLimit: v })} label="Lock HeadStart at my limit" description="Full-screen break screen. You can always take a break, unlock for 15 min, or turn this off" />
        <Toggle checked={s.glowEnabled} onChange={(v) => st.setSettings({ glowEnabled: v })} label="Screen-edge glow" description="Gentle amber border for break reminders" />
        <Slider label="Break reminder every" icon={Bell} value={s.breakEveryMins} onChange={(v) => st.setSettings({ breakEveryMins: v })} min={20} max={120} step={5} unit=" min" />
        <Toggle checked={st.consent === 'granted'} onChange={(v) => st.setConsent(v ? 'granted' : 'declined')} label="Auto-track active screen time" description="Counts minutes while HeadStart is open and you’re active" />
      </div>
    </Card>
  )
}

const GUIDES = {
  android: {
    label: 'Android',
    steps: [
      ['Pause apps at a limit', 'Settings → Digital Wellbeing & parental controls → Dashboard → pick an app → App timer. The app pauses when time is up; remove the timer anytime.'],
      ['Bedtime mode', 'Digital Wellbeing → Bedtime mode: greyscale + Do Not Disturb at night.'],
      ['Dim the whole screen', 'Settings → Accessibility → Extra dim (or pull down Quick Settings → Extra dim).'],
      ['Cut blue light', 'Settings → Display → Night Light / Eye comfort shield.'],
    ],
  },
  ios: {
    label: 'iPhone / iPad',
    steps: [
      ['Pause apps at a limit', 'Settings → Screen Time → App Limits → Add Limit. Turn on “Block at End of Limit”. Remove or extend it anytime.'],
      ['Downtime', 'Settings → Screen Time → Downtime: only allowed apps at night.'],
      ['Dim the whole screen', 'Settings → Accessibility → Display & Text Size → Reduce White Point.'],
      ['Cut blue light', 'Settings → Display & Brightness → Night Shift.'],
    ],
  },
  windows: {
    label: 'Windows',
    steps: [
      ['Limit apps', 'Microsoft Family Safety → your account → Screen time → App and game limits.'],
      ['Brightness', 'Settings → System → Display → Brightness (or the Quick Settings slider).'],
      ['Cut blue light', 'Settings → System → Display → Night light → Schedule.'],
      ['Focus sessions', 'Clock app → Focus sessions to block distractions while studying.'],
    ],
  },
  mac: {
    label: 'Mac',
    steps: [
      ['Limit apps', 'System Settings → Screen Time → App Limits.'],
      ['Downtime', 'System Settings → Screen Time → Downtime.'],
      ['Cut blue light', 'System Settings → Displays → Night Shift.'],
      ['Brightness', 'Use the brightness keys or Control Centre → Display.'],
    ],
  },
}
const detect = () => {
  const ua = navigator.userAgent || ''
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/mac/i.test(ua)) return 'mac'
  return 'windows'
}

export function DeviceControls() {
  const [os, setOs] = useState(detect)
  const g = GUIDES[os]
  return (
    <Card title="Control your whole device" icon={Smartphone} tone="info"
      subtitle="Browsers can’t change system brightness or close other apps. Your device’s own tools can, in about 2 minutes.">
      <div role="tablist" className="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1">
        {Object.entries(GUIDES).map(([k, v]) => (
          <button key={k} role="tab" aria-selected={os === k} onClick={() => setOs(k)}
            className={cx('shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold cursor-pointer', os === k ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>{v.label}</button>
        ))}
      </div>
      <ol className="space-y-3">
        {g.steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{i + 1}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{t}</span><span className="block text-[13px] leading-snug text-muted">{d}</span></span>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-start gap-2 text-xs text-muted"><Lock size={13} className="mt-0.5 shrink-0" /> Menu names vary slightly by device maker and OS version.</p>
    </Card>
  )
}
