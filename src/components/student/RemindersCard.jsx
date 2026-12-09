import { useState } from 'react'
import { BellRing, Droplets } from 'lucide-react'
import { Card, Toggle, cx } from '../ui'
import { useScreenTime } from '../../context/ScreenTimeContext'

export default function RemindersCard() {
  const st = useScreenTime()
  const [perm, setPerm] = useState(() => { try { return Notification.permission } catch { return 'unsupported' } })
  const options = [[0, 'Off'], [30, '30 min'], [60, '1 hour'], [90, '90 min']]
  return (
    <Card title="Reminders" icon={BellRing} tone="info" subtitle="Gentle nudges while HeadStart is open in a tab">
      <div className="space-y-5">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Droplets size={15} style={{ color: 'var(--c-water)' }} /> Drink-water reminder</p>
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-surface-2 p-1">
            {options.map(([v, l]) => (
              <button key={v} onClick={() => st.setSettings({ waterEveryMins: v })} aria-pressed={st.settings.waterEveryMins === v}
                className={cx('rounded-lg px-2 py-1.5 text-[13px] font-semibold cursor-pointer', st.settings.waterEveryMins === v ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>{l}</button>
            ))}
          </div>
        </div>
        <Toggle checked={st.settings.checkinReminder} onChange={(v) => st.setSettings({ checkinReminder: v })}
          label="Evening check-in reminder" description="At 9 PM if you haven’t logged that day" />
        {perm !== 'granted' && perm !== 'unsupported' && (
          <button onClick={async () => setPerm(await st.requestNotifications())}
            className="w-full rounded-xl border border-dashed border-line px-3 py-2.5 text-sm font-semibold text-brand hover:bg-surface-2 cursor-pointer">
            {perm === 'denied' ? 'Notifications are blocked in your browser settings' : 'Also show desktop notifications'}
          </button>
        )}
        {perm === 'granted' && <p className="text-xs text-ok">Desktop notifications are on.</p>}
      </div>
    </Card>
  )
}
