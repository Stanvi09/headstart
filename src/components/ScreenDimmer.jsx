import { useScreenTime } from '../context/ScreenTimeContext'

/** In-app brightness: a click-through dark layer plus an optional warm (low blue light) tint. */
export default function ScreenDimmer() {
  const st = useScreenTime()
  if (!st?.enabled) return null
  const dim = st.dimLevel || 0
  return (
    <>
      {dim > 0 && <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] bg-black transition-opacity duration-700" style={{ opacity: dim / 100 }} />}
      {st.settings.warmFilter && <div aria-hidden className="pointer-events-none fixed inset-0 z-[96]" style={{ background: 'rgba(255, 140, 20, 0.14)', mixBlendMode: 'multiply' }} />}
    </>
  )
}
