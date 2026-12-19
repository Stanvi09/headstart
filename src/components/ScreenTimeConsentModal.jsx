import { MonitorSmartphone, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useScreenTime } from '../context/ScreenTimeContext'
import { Button, Modal } from './ui'

export default function ScreenTimeConsentModal() {
  const st = useScreenTime()
  if (!st?.enabled || st.consent) return null
  return (
    <Modal open title="Track screen time automatically?" dismissable={false}>
      <div className="space-y-4 text-[15px]">
        <div className="flex gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><MonitorSmartphone size={20} /></span>
          <p className="text-muted">
            HeadStart can count your <b className="text-ink">active screen time</b> while this website is open and in use, so you don't have to guess.
            It powers your risk score, eye-break reminders and the screen-time context your doctor sees in episode reports.
          </p>
        </div>
        <ul className="space-y-2 rounded-xl bg-surface-2 p-4 text-sm text-muted">
          <li className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-ok" /><span>Counts only <b className="text-ink">minutes</b> while this tab is visible and you're active. No keystrokes, sites or content.</span></li>
          <li className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-ok" />Pauses automatically after 5 minutes idle or when you switch tabs.</li>
          <li className="flex gap-2"><SlidersHorizontal size={16} className="mt-0.5 shrink-0 text-ok" />Add phone/laptop time from other apps with the manual slider anytime.</li>
        </ul>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => st.setConsent('declined')}>No thanks, I'll enter it manually</Button>
          <Button onClick={() => st.setConsent('granted')}>Allow auto-tracking</Button>
        </div>
      </div>
    </Modal>
  )
}
