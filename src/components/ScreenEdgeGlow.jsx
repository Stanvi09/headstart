import { Droplets, Eye, Coffee } from 'lucide-react'
import { useScreenTime } from '../context/ScreenTimeContext'
import { Button } from './ui'

export default function ScreenEdgeGlow() {
  const st = useScreenTime()
  if (!st?.glow) return null
  return (
    <>
      <div className="edge-glow pointer-events-none fixed inset-0 z-[55]" aria-hidden />
      <div role="status" className="fade-up fixed bottom-24 left-1/2 z-[56] lg:bottom-6 w-[min(560px,92vw)] -translate-x-1/2 rounded-2xl border border-brand/40 bg-surface p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn"><Eye size={20} /></span>
          <div className="flex-1">
            <p className="font-semibold">Time for an eye & water break</p>
            <p className="mt-0.5 text-sm text-muted">{st.glow.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" icon={Droplets} onClick={st.takeBreak}>I took a break</Button>
              <Button size="sm" variant="outline" icon={Coffee} onClick={() => st.dismissGlow(20)}>Remind me in 20 min</Button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
