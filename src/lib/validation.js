export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const normalizeEmail = (e) => e.trim().toLowerCase()
export const isValidEmail = (e) => EMAIL_RE.test(e.trim())

export function passwordStrength(pw) {
  let s = 0
  if (pw.length >= 6) s++
  if (pw.length >= 10) s++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  return [
    { label: 'Too short', tone: 'danger' }, { label: 'Weak', tone: 'danger' }, { label: 'Fair', tone: 'warn' },
    { label: 'Good', tone: 'ok' }, { label: 'Strong', tone: 'ok' }, { label: 'Very strong', tone: 'ok' },
  ][pw.length < 6 ? 0 : s]
}
