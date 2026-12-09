export const localDate = (d = new Date()) => d.toLocaleDateString('en-CA') // YYYY-MM-DD in local time

export const shiftDate = (iso, days) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return localDate(d)
}

export const shortDay = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export const weekday = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })

export function timeAgo(ts) {
  if (!ts) return ''
  const s = Math.round((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return `${d} day${d > 1 ? 's' : ''} ago`
}

export function timeLeft(ts) {
  const ms = new Date(ts).getTime() - Date.now()
  if (ms <= 0) return 'expired'
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`
}

export const fmtMins = (mins = 0) => {
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  return h ? `${h}h ${m}m` : `${m}m`
}
