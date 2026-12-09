import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X, Minus, Plus, Eye, EyeOff, Lock } from 'lucide-react'

export const cx = (...c) => c.filter(Boolean).join(' ')

const TONES = {
  neutral: 'bg-surface-2 text-muted',
  brand: 'bg-brand-soft text-brand',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
}
export const toneClass = (t) => TONES[t] || TONES.neutral
export const TONE_VAR = { ok: 'var(--ok)', warn: 'var(--warn)', danger: 'var(--danger)', info: 'var(--info)', brand: 'var(--brand)', neutral: 'var(--muted)' }

export function Card({ title, subtitle, icon: Icon, action, children, className, bodyClass, tone, accent }) {
  return (
    <section className={cx('relative flex flex-col overflow-hidden rounded-[22px] border border-line/70 bg-surface shadow-card fade-up', className)}>
      {accent && <span className="absolute inset-x-0 top-0 h-1" style={{ background: accent }} />}
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-5 pb-3">
          <div className="flex min-w-[min(100%,210px)] flex-1 items-center gap-3">
            {Icon && (
              <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', toneClass(tone || 'brand'))}>
                <Icon size={18} />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold leading-tight text-ink">{title}</h3>
              {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-muted">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="max-w-full shrink-0">{action}</div>}
        </header>
      )}
      <div className={cx('flex-1 px-5 pb-5', !title && !action && 'pt-5', bodyClass)}>{children}</div>
    </section>
  )
}

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, ...rest }) {
  const v = {
    primary: 'bg-brand text-brand-ink shadow-sm hover:brightness-110 active:scale-[.98]',
    secondary: 'bg-surface-2 text-ink hover:bg-line',
    outline: 'border border-line bg-surface text-ink hover:bg-surface-2',
    ghost: 'text-muted hover:text-ink hover:bg-surface-2',
    danger: 'bg-danger text-white hover:brightness-110',
    ok: 'bg-ok text-white hover:brightness-110 active:scale-[.98]',
  }[variant]
  const s = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-5 text-[15px] gap-2' }[size]
  return (
    <button
      className={cx('inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand cursor-pointer', v, s, className)}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} />}
      {children}
    </button>
  )
}

export function Badge({ tone = 'neutral', icon: Icon, children, className }) {
  return (
    <span className={cx('inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', toneClass(tone), className)}>
      {Icon && <Icon size={12} className="shrink-0" />}
      <span className="truncate">{children}</span>
    </span>
  )
}

export function Spinner({ label = 'Loading…', className }) {
  return (
    <div className={cx('flex items-center justify-center gap-2 py-10 text-sm text-muted', className)}>
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  )
}

/** Skeleton dashboard shown while data loads (perceived speed). */
export function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-10 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}</div>
      <div className="grid gap-5 lg:grid-cols-3"><div className="skeleton h-80 lg:col-span-2" /><div className="skeleton h-80" /></div>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      {Icon && <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 text-muted"><Icon size={22} /></span>}
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  )
}

/** Tiny inline trend line. values: number[] */
export function Sparkline({ values = [], color = 'var(--brand)', height = 34, fill = true }) {
  const id = useId().replace(/:/g, '')
  const v = values.filter((x) => x != null && !Number.isNaN(x))
  if (v.length < 2) return <div style={{ height }} />
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1
  const pts = v.map((x, i) => [(i / (v.length - 1)) * 100, 4 + (1 - (x - min) / span) * (height - 8)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ')
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {fill && <path d={`${d} L100 ${height} L0 ${height} Z`} fill={`url(#${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts.at(-1)[0]} cy={pts.at(-1)[1]} r="2.6" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Health-app metric tile: label, big value, delta, sparkline. */
export function Stat({ label, value, unit, sub, tone, icon: Icon, color, trend, className }) {
  const c = color || TONE_VAR[tone] || 'var(--brand)'
  return (
    <div className={cx('flex min-h-[132px] flex-col rounded-[22px] border border-line/70 bg-surface p-4 shadow-card fade-up', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-semibold text-muted">{label}</span>
        {Icon && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${c} 14%, transparent)`, color: c }}><Icon size={16} /></span>}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="font-display text-[30px] font-bold leading-none tracking-tight text-ink tabular">{value}</span>
        {unit && <span className="text-sm font-semibold text-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-1 truncate text-xs text-muted">{sub}</div>}
      {trend && <div className="mt-auto pt-2"><Sparkline values={trend} color={c} height={30} /></div>}
    </div>
  )
}

/** Concentric activity rings. rings: [{label, value, max, color, display}] */
export function ActivityRings({ rings, size = 190, stroke = 16, center }) {
  const gap = 4
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img"
        aria-label={rings.map((r) => `${r.label} ${r.display}`).join(', ')}>
        {rings.map((r, i) => {
          const rad = size / 2 - stroke / 2 - i * (stroke + gap)
          const len = 2 * Math.PI * rad
          const pct = Math.max(0, Math.min(1, r.value / r.max))
          return (
            <g key={r.label}>
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeOpacity=".16" strokeWidth={stroke} />
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={len} strokeDashoffset={len * (1 - pct) || 0.0001} className="ring-anim" style={{ '--len': len, transition: 'stroke-dashoffset .6s ease' }} />
            </g>
          )
        })}
      </svg>
      {center && <div className="absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  )
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">{label}</label>}
      {children}
      {error ? <p className="text-[13px] font-medium text-danger" role="alert">{error}</p>
        : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

export const inputClass =
  'w-full h-11 rounded-xl border border-line bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted/70 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand-soft'

export function Input({ className, invalid, ...rest }) {
  return <input className={cx(inputClass, invalid && 'border-danger focus:border-danger', className)} {...rest} />
}

export function PasswordInput({ invalid, ...rest }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className={cx(inputClass, 'pr-11', invalid && 'border-danger')}
        {...rest}
      />
      <button
        type="button" onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink cursor-pointer"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}

export function Slider({ label, value, onChange, min = 0, max = 10, step = 1, unit = '', icon: Icon, valueTone, note, color }) {
  const id = useId()
  const fill = ((value - min) / (max - min)) * 100
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
          {Icon && <Icon size={15} className="shrink-0" style={{ color: color || 'var(--muted)' }} />}<span className="truncate">{label}</span>
        </label>
        <span className={cx('shrink-0 rounded-lg px-2 py-0.5 text-sm font-bold tabular', toneClass(valueTone || 'brand'))}>
          {value}{unit}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        style={{ '--fill': `${fill}%`, ...(color ? { '--track': color } : {}) }} onChange={(e) => onChange(Number(e.target.value))} />
      {note && <p className="mt-1.5 text-xs leading-snug text-muted">{note}</p>}
    </div>
  )
}

export function Stepper({ label, value, onChange, min = 0, max = 10, icon: Icon, unit, color }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
        {Icon && <Icon size={15} className="shrink-0" style={{ color: color || 'var(--muted)' }} />}<span className="truncate">{label}</span>
      </span>
      <div className="flex shrink-0 items-center rounded-xl border border-line bg-surface">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(Math.max(min, value - 1))}
          className="grid h-9 w-9 place-items-center text-muted hover:text-ink cursor-pointer"><Minus size={15} /></button>
        <span className="w-10 text-center text-sm font-bold tabular">{value}{unit}</span>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(Math.min(max, value + 1))}
          className="grid h-9 w-9 place-items-center text-muted hover:text-ink cursor-pointer"><Plus size={15} /></button>
      </div>
    </div>
  )
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <div className={cx('flex items-center justify-between gap-4', disabled && 'opacity-50')}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="block text-xs leading-snug text-muted">{description}</span>}
      </span>
      <button
        type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition cursor-pointer', checked ? 'bg-brand' : 'bg-line')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </div>
  )
}

/** Segmented control; scrolls sideways instead of overflowing on narrow screens. */
export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div role="tablist" className={cx('no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1', className)}>
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cx('inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer',
            value === t.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {t.icon && <t.icon size={14} />}{t.label}
          {t.count != null && <span className={cx('rounded-full px-1.5 text-[11px]', value === t.value ? 'bg-brand-soft text-brand' : 'bg-surface')}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, dismissable = true, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open || !dismissable) return
    const k = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, dismissable, onClose])
  if (!open) return null
  // Rendered at <body> level so cards with animations can never trap or clip it.
  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => dismissable && onClose?.()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={cx('max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl fade-up sm:rounded-3xl', width)} onClick={(e) => e.stopPropagation()}>
        {title && (
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            {dismissable && <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink cursor-pointer"><X size={20} /></button>}
          </div>
        )}
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Avatar({ name = '', size = 36, tone = 'brand' }) {
  const initials = name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className={cx('inline-grid shrink-0 place-items-center rounded-full font-bold', toneClass(tone))}
      style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials || '?'}</span>
  )
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <p className="text-[13px] font-semibold text-muted">{eyebrow}</p>}
        <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[32px]">{title}</h1>
        {children && <p className="mt-1 text-[15px] leading-relaxed text-muted">{children}</p>}
      </div>
      {actions && <div className="max-w-full">{actions}</div>}
    </div>
  )
}

export function PrivacyNote({ children }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px] leading-snug text-muted">
      <Lock size={14} className="mt-0.5 shrink-0" aria-hidden /><span className="min-w-0">{children}</span>
    </div>
  )
}
