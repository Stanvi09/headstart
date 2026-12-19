import { useEffect, useId, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Sun, LogOut, MonitorSmartphone, Shuffle, Loader2, Glasses, Menu, X, Home, LineChart, ShieldCheck, MapPin, PenLine, Timer, MoreHorizontal, ClipboardPlus, ClipboardList, Inbox } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useScreenTime } from '../context/ScreenTimeContext'
import { useToast } from '../context/ToastContext'
import { DEMO_MODE } from '../lib/firebase'
import { ROLES, roleHome, roleInfo } from '../lib/roles'
import { fmtMins } from '../lib/date'
import { Avatar, cx } from './ui'
import ScreenEdgeGlow from './ScreenEdgeGlow'
import ScreenTimeConsentModal from './ScreenTimeConsentModal'
import ScreenDimmer from './ScreenDimmer'
import ScreenLock from './ScreenLock'

export function LogoMark({ size = 34 }) {
  const gid = 'lg' + useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6366f1" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient></defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gid})`} />
      <circle cx="32" cy="32" r="17" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="6" />
      <path d="M32 15a17 17 0 0 1 16.2 22" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M24 33l5 5 11-12" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Logo({ className, light }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cx('font-display text-[20px] font-bold tracking-tight', light ? 'text-side-ink' : 'text-ink')}>HeadStart</span>
    </span>
  )
}

export function ThemeToggle({ compact, onSide }) {
  const { amber, toggle } = useTheme()
  return (
    <button onClick={toggle} title="Low-glare warm theme for light sensitivity" aria-pressed={amber}
      className={cx('inline-flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-semibold transition cursor-pointer',
        onSide ? 'text-side-muted hover:bg-side-hover hover:text-side-ink' : 'border border-line bg-surface text-muted hover:text-ink',
        compact && 'w-auto')}>
      {amber ? <Sun size={17} className="shrink-0" /> : <Glasses size={17} className="shrink-0" />}
      <span className={compact ? 'hidden truncate sm:inline' : 'truncate'}>{amber ? 'Daylight mode' : 'Migraine-safe mode'}</span>
    </button>
  )
}

function DemoSwitcher() {
  const { profile, switchToDemoRole } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const change = async (role) => {
    setBusy(true)
    try {
      await switchToDemoRole(role)
      navigate(roleHome(role))
      toast.info(`Now previewing the ${roleInfo(role).label} dashboard`)
    } catch (e) {
      toast.error(`Demo switch failed: ${e.message}`)
    } finally { setBusy(false) }
  }
  return (
    <div className="rounded-xl border border-dashed border-side-muted/40 p-2.5">
      <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-side-muted">
        {busy ? <Loader2 size={12} className="animate-spin" /> : <Shuffle size={12} />} Demo view
      </label>
      <select value={profile?.role || ''} onChange={(e) => change(e.target.value)} disabled={busy}
        className="h-9 w-full rounded-lg border-0 bg-side-hover px-2 text-[13px] font-semibold text-side-ink outline-none cursor-pointer" aria-label="Switch demo role">
        {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
    </div>
  )
}

function ScreenPill() {
  const st = useScreenTime()
  if (!st?.enabled || st.consent !== 'granted') return null
  const limit = st.settings.dailyLimitHours * 60
  const pct = Math.min(100, (st.todayMins / limit) * 100)
  const over = st.todayMins >= limit
  return (
    <div className="rounded-xl bg-side-hover p-3" title="Verified active screen time in HeadStart today (syncs every minute)">
      <div className="flex items-center justify-between text-[12px] font-semibold text-side-muted">
        <span className="flex items-center gap-1.5"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative h-2 w-2 rounded-full bg-emerald-400" /></span>In HeadStart today</span>
        <MonitorSmartphone size={14} />
      </div>
      <div className="mt-1 font-display text-lg font-bold text-side-ink tabular">{fmtMins(st.todayMins)} <span className="text-xs font-medium text-side-muted">/ {st.settings.dailyLimitHours}h</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/25">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: over ? 'var(--c-pain)' : 'var(--c-screen)' }} />
      </div>
    </div>
  )
}

const NAV = {
  student: [
    { to: '', label: 'Today', icon: Home, tab: true },
    { to: '/report', label: 'Report', icon: ClipboardPlus, tab: true },
    { to: '/reports', label: 'My reports', icon: ClipboardList },
    { to: '/log', label: 'Log', icon: PenLine, tab: true },
    { to: '/insights', label: 'Trends', icon: LineChart, tab: true },
    { to: '/focus', label: 'Focus', icon: Timer },
    { to: '/care', label: 'Care circle', icon: ShieldCheck },
    { to: '/campus', label: 'Campus help', icon: MapPin },
  ],
  doctor: [
    { to: '', label: 'Reports', icon: Inbox, tab: true },
    { to: '/patients', label: 'Patient trends', icon: LineChart, tab: true },
    { to: '/campus', label: 'Campus help', icon: MapPin },
  ],
  default: [
    { to: '', label: 'Overview', icon: Home, tab: true },
    { to: '/campus', label: 'Campus help', icon: MapPin, tab: true },
  ],
}

function Sidebar({ onNavigate }) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const info = roleInfo(profile?.role)
  const base = roleHome(profile?.role)
  const items = NAV[profile?.role] || NAV.default
  return (
    <div className="flex h-full flex-col gap-5 bg-side p-4 text-side-ink">
      <Link to={base} onClick={onNavigate} className="px-1 pt-1"><Logo light /></Link>
      <div className="flex items-center gap-2 rounded-xl bg-side-hover px-3 py-2 text-[12px] font-semibold text-side-muted">
        <info.icon size={14} className="shrink-0" /> <span className="truncate">{info.label}</span>
      </div>
      <nav className="space-y-1">
        {items.map((it) => (
          <NavLink key={it.label} to={base + it.to} end onClick={onNavigate}
            className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition',
              isActive ? 'bg-brand text-brand-ink shadow-sm' : 'text-side-muted hover:bg-side-hover hover:text-side-ink')}>
            <it.icon size={18} className="shrink-0" /> {it.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto space-y-3">
        <ScreenPill />
        {DEMO_MODE && <DemoSwitcher />}
        <ThemeToggle onSide />
        <div className="flex items-center gap-2.5 border-t border-side-hover pt-3">
          <Avatar name={profile?.full_name} size={36} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-semibold">{profile?.full_name}</div>
            <div className="truncate text-[11px] text-side-muted">{profile?.email}</div>
          </div>
          <button onClick={async () => { await signOut(); navigate('/login') }} title="Sign out" aria-label="Sign out"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-side-muted hover:bg-side-hover hover:text-side-ink cursor-pointer">
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}

function BottomNav({ onMore }) {
  const { profile } = useAuth()
  const base = roleHome(profile?.role)
  const items = (NAV[profile?.role] || NAV.default).filter((i) => i.tab)
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
      <div className="mx-auto flex max-w-lg">
        {items.map((it) => (
          <NavLink key={it.label} to={base + it.to} end
            className={({ isActive }) => cx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition', isActive ? 'text-brand' : 'text-muted')}>
            {({ isActive }) => (<>
              <span className={cx('grid h-8 w-12 place-items-center rounded-full transition', isActive && 'bg-brand-soft')}><it.icon size={19} /></span>
              {it.label}
            </>)}
          </NavLink>
        ))}
        <button onClick={onMore} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted cursor-pointer">
          <span className="grid h-8 w-12 place-items-center rounded-full"><MoreHorizontal size={19} /></span>More
        </button>
      </div>
    </nav>
  )
}

export default function AppShell() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <div className="min-h-screen lg:pl-[264px]">
      <ScreenEdgeGlow />
      <ScreenTimeConsentModal />
      <ScreenLock />
      <ScreenDimmer />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] overflow-y-auto lg:block">
        <Sidebar />
      </aside>
      {/* mobile / narrow top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-2"><ThemeToggle compact /></div>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl border border-line text-ink cursor-pointer"><Menu size={20} /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] overflow-y-auto shadow-2xl fade-up">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl text-side-muted hover:text-side-ink cursor-pointer"><X size={18} /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <BottomNav onMore={() => setOpen(true)} />
      <main className="mx-auto max-w-[1280px] px-4 pb-6 pt-5 sm:px-6 lg:px-8 lg:py-8">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-[1280px] px-4 pb-28 text-xs text-muted sm:px-6 lg:px-8 lg:pb-8">
        HeadStart supports self-care and academic accommodations. It is not a diagnosis. Seek medical care for severe or unusual headaches.
      </footer>
    </div>
  )
}
