import { Activity, ShieldCheck, Users } from 'lucide-react'
import { Logo, LogoMark, ThemeToggle } from './AppShell'
import { ActivityRings } from './ui'

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-side p-12 text-side-ink lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-40 blur-3xl" style={{ background: 'radial-gradient(circle, var(--hero-b), transparent 65%)' }} />
        <div className="pointer-events-none absolute -bottom-48 -left-24 h-[460px] w-[460px] rounded-full opacity-30 blur-3xl" style={{ background: 'radial-gradient(circle, var(--c-water), transparent 65%)' }} />
        <div className="relative flex items-center gap-2.5"><LogoMark /><span className="font-display text-2xl font-bold">HeadStart</span></div>
        <div className="relative my-auto flex items-center gap-8 py-10">
          <ActivityRings size={210} stroke={18} rings={[
            { label: 'Sleep', value: 7.2, max: 8, color: 'var(--c-sleep)', display: '7.2h' },
            { label: 'Water', value: 1.9, max: 2.5, color: 'var(--c-water)', display: '1.9L' },
            { label: 'Screen', value: 2.6, max: 4, color: 'var(--c-screen)', display: '2h 36m' },
          ]} center={<div><div className="font-display text-3xl font-bold">18%</div><div className="text-[10px] font-bold uppercase tracking-wider text-side-muted">risk</div></div>} />
          <ul className="space-y-3 text-[15px] text-side-muted">
            <li className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--c-sleep)' }} />Sleep 7.2h</li>
            <li className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--c-water)' }} />Water 1.9L</li>
            <li className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--c-screen)' }} />Screen 2h 36m</li>
          </ul>
        </div>
        <div className="relative max-w-lg">
          <h2 className="font-display text-[40px] font-bold leading-[1.08] tracking-tight">Catch the migraine before it catches your semester.</h2>
          <ul className="mt-6 space-y-3 text-[15px] text-side-muted">
            <li className="flex items-center gap-3"><Activity size={18} className="shrink-0 text-side-ink" /> Predictive 0–100% risk from sleep, screens, meals and fluids</li>
            <li className="flex items-center gap-3"><ShieldCheck size={18} className="shrink-0 text-side-ink" /> AI-assessed, doctor-certified deadline extensions</li>
            <li className="flex items-center gap-3"><Users size={18} className="shrink-0 text-side-ink" /> A consent-based care circle: you choose who sees what</li>
          </ul>
        </div>
      </aside>
      <main className="flex flex-col px-5 py-6 sm:px-12">
        <div className="flex items-center justify-between gap-3">
          <span className="lg:invisible"><Logo /></span>
          <ThemeToggle compact />
        </div>
        <div className="mx-auto my-auto w-full max-w-[440px] py-10">
          <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  )
}
