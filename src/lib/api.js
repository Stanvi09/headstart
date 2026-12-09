/**
 * HeadStart data layer (Firebase Auth + Cloud Firestore).
 * Every screen talks to the backend only through these functions.
 * Privacy is enforced by firestore.rules; `visible_to` arrays list exactly which
 * care-circle members may read a shared document, based on the student's privacy settings.
 */
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, signOut as fbSignOut, onAuthStateChanged,
} from 'firebase/auth'
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, onSnapshot,
  serverTimestamp, runTransaction, Timestamp, writeBatch,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { computeRisk } from './risk'
import { localDate, shiftDate } from './date'

// ---------- helpers ----------
const plain = (snap) => {
  if (!snap.exists()) return null
  const out = { id: snap.id }
  for (const [k, v] of Object.entries(snap.data())) out[k] = v instanceof Timestamp ? v.toDate().toISOString() : v
  return out
}
const listOf = (qs) => qs.docs.map(plain)
const byDateAsc = (a, b) => String(a.log_date).localeCompare(String(b.log_date))
const newest = (k) => (a, b) => String(b[k] || '').localeCompare(String(a[k] || ''))
export const isDemoEmail = (e = '') => e.toLowerCase().endsWith('@headstart.demo')
const err = (message, code) => Object.assign(new Error(message), { code })

export const DEFAULT_PRIVACY = {
  professor: { health_passes: true },
  lab_assistant: { health_passes: true, live_alerts: true },
  doctor: { habit_logs: true, health_passes: true, live_alerts: true, diary: false },
  roommate: { live_alerts: true },
  warden: { live_alerts: true, meal_flags: true },
  parent: { weekly_digest: true, live_alerts: true },
  counselor: { anonymous_aggregate: true },
}
const ROLE_SET = ['student', 'professor', 'lab_assistant', 'doctor', 'roommate', 'warden', 'parent', 'counselor']

// ---------- auth ----------
export const onAuth = (cb) => onAuthStateChanged(auth, cb)
export const currentUser = () => auth.currentUser

const FRIENDLY = {
  'auth/invalid-credential': 'Incorrect email or password. Remember: passwords are case-sensitive.',
  'auth/wrong-password': 'Incorrect email or password. Remember: passwords are case-sensitive.',
  'auth/user-not-found': 'Incorrect email or password. Remember: passwords are case-sensitive.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a minute and try again.',
  'auth/network-request-failed': 'No internet connection. Check your network and try again.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/internal-error': 'The sign-in service is busy right now. Please wait a few seconds and try again.',
  'unavailable': 'Can’t reach the server right now. Check your connection and try again.',
  'deadline-exceeded': 'The server took too long to respond. Please try again.',
}
export const friendly = (e) => {
  if (FRIENDLY[e?.code]) return FRIENDLY[e.code]
  if (/DB_TIMEOUT|INTERNAL/i.test(e?.message || '')) return FRIENDLY['auth/internal-error']
  if (e?.code === 'permission-denied') return 'You don’t have permission to do that.'
  // HeadStart's own errors (no Firebase code) already have readable messages
  if (!e?.code || e.code === 'unverified') return e?.message || 'Something went wrong. Please try again.'
  return 'Something went wrong. Please try again.'
}

// Firebase occasionally returns temporary errors (e.g. DB_TIMEOUT). Retry those quietly.
const TRANSIENT = /auth\/internal-error|auth\/network-request-failed|DB_TIMEOUT|unavailable|deadline-exceeded/i
async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= tries - 1 || !TRANSIENT.test(`${e?.code} ${e?.message}`)) throw e
      await new Promise((r) => setTimeout(r, 700 * 2 ** i))
    }
  }
}

export async function signUp({ email, password, fullName, role, dept = null }) {
  const r = ROLE_SET.includes(role) ? role : 'student'
  const cred = await withRetry(() => createUserWithEmailAndPassword(auth, email, password))
  const uid = cred.user.uid
  const profile = { full_name: fullName, email, role: r, department_or_hostel: dept, privacy_settings: DEFAULT_PRIVACY, created_at: serverTimestamp() }
  const b = writeBatch(db)
  b.set(doc(db, 'users', uid), profile)
  b.set(doc(db, 'emailIndex', email), { uid, role: r, full_name: fullName })
  await b.commit()
  if (!isDemoEmail(email)) {
    await sendEmailVerification(cred.user, { url: window.location.origin + '/login' })
    await fbSignOut(auth)
  }
  return { uid, needsVerification: !isDemoEmail(email) }
}

export async function signIn(email, password) {
  const cred = await withRetry(() => signInWithEmailAndPassword(auth, email, password))
  if (!cred.user.emailVerified && !isDemoEmail(email)) {
    await fbSignOut(auth)
    throw err('Please verify your email first. Open the link we sent to your inbox, then sign in again.', 'unverified')
  }
  return cred.user
}

export async function resendVerification(email, password) {
  const cred = await withRetry(() => signInWithEmailAndPassword(auth, email, password))
  await withRetry(() => sendEmailVerification(cred.user, { url: window.location.origin + '/login' }))
  await fbSignOut(auth)
}
export const resetPassword = (email) => withRetry(() => sendPasswordResetEmail(auth, email, { url: window.location.origin + '/login' }))
export const signOut = () => fbSignOut(auth)

// ---------- profiles ----------
export async function getProfile(uid) { return plain(await getDoc(doc(db, 'users', uid))) }
export async function updateProfile(uid, patch) {
  const allowed = {}
  for (const k of ['full_name', 'department_or_hostel', 'privacy_settings']) if (k in patch) allowed[k] = patch[k]
  await updateDoc(doc(db, 'users', uid), allowed)
  if ('full_name' in allowed) {
    const p = await getProfile(uid)
    await setDoc(doc(db, 'emailIndex', p.email), { uid, role: p.role, full_name: p.full_name })
  }
  const p = await getProfile(uid)
  if (p.role === 'student') await refreshVisibility(p)
  return p
}

// ---------- care circle ----------
export async function myCareCircle(uid) {
  const qs = await getDocs(query(collection(db, 'careLinks'), where('student_id', '==', uid)))
  return listOf(qs).map((l) => ({ link_id: l.id, member_id: l.member_id, full_name: l.member_name, email: l.member_email, role: l.member_role, added_at: l.created_at }))
    .sort((a, b) => String(a.added_at).localeCompare(String(b.added_at)))
}

export async function addCareMember(student, email) {
  const e = email.trim().toLowerCase()
  const idx = await getDoc(doc(db, 'emailIndex', e))
  if (!idx.exists()) throw err(`No HeadStart account uses ${e}. Ask them to register first, or add them as a WhatsApp help contact instead.`)
  const m = idx.data()
  if (m.uid === student.id) throw err('You cannot add yourself.')
  if (m.role === 'student') throw err('That account is registered as a student. Friends should register as Roommate / Peer Buddy.')
  await setDoc(doc(db, 'careLinks', `${student.id}_${m.uid}`), {
    student_id: student.id, member_id: m.uid, member_role: m.role, member_name: m.full_name, member_email: e,
    student_name: student.full_name, created_at: serverTimestamp(),
  })
  await refreshVisibility(student)
  return { id: m.uid, full_name: m.full_name, role: m.role, email: e }
}

export async function removeCareLink(linkId, student) {
  await deleteDoc(doc(db, 'careLinks', linkId))
  if (student) await refreshVisibility(student)
}

/** Students who added me, with what they let my role see. */
export async function myStudents(me) {
  const qs = await getDocs(query(collection(db, 'careLinks'), where('member_id', '==', me.id)))
  const links = listOf(qs)
  const rows = await Promise.all(links.map(async (l) => {
    const s = await getProfile(l.student_id).catch(() => null)
    return s && { link_id: l.id, student_id: s.id, full_name: s.full_name, department_or_hostel: s.department_or_hostel, permissions: s.privacy_settings?.[me.role] || {} }
  }))
  return rows.filter(Boolean).sort((a, b) => a.full_name.localeCompare(b.full_name))
}

/** Who in the circle may see `resource` (optionally only one role). */
const audience = (circle, privacy, resource, onlyRole) =>
  circle.filter((m) => (!onlyRole || m.role === onlyRole) && privacy?.[m.role]?.[resource]).map((m) => m.member_id)

/** Re-share the student's shared docs after their circle or privacy changes. */
export async function refreshVisibility(student) {
  const circle = await myCareCircle(student.id)
  const ps = student.privacy_settings || {}
  const jobs = []
  const alertRef = doc(db, 'liveAlerts', student.id)
  jobs.push(getDoc(alertRef).then((s) => s.exists() && updateDoc(alertRef, { visible_to: audience(circle, ps, 'live_alerts') })))
  const flagRef = doc(db, 'flags', student.id)
  jobs.push(getDoc(flagRef).then((s) => s.exists() && updateDoc(flagRef, { visible_to: audience(circle, ps, 'meal_flags', 'warden') })))
  const digRef = doc(db, 'digests', student.id)
  jobs.push(getDoc(digRef).then((s) => s.exists() && updateDoc(digRef, { visible_to: audience(circle, ps, 'weekly_digest', 'parent') })))
  const passes = await listMyPasses(student.id)
  for (const p of passes.filter((x) => x.status === 'pending')) {
    jobs.push(updateDoc(doc(db, 'passes', p.id), { visible_to: passAudience(circle, ps, p.target_role) }))
  }
  await Promise.all(jobs)
}

// ---------- habit logs (risk computed with the shared engine; rules re-check it) ----------
export async function getLogs(studentId) {
  const qs = await getDocs(query(collection(db, 'habitLogs'), where('student_id', '==', studentId)))
  return listOf(qs).sort(byDateAsc)
}

const LOG_FIELDS = ['sleep_hours', 'screen_time_hours', 'auto_tracked_screen_mins', 'hydration_liters', 'skipped_meals', 'caffeine_cups', 'pain_level', 'painkiller_count', 'symptoms']

/** Merge a patch into a day's log inside a transaction and recompute the risk score. */
export async function upsertLog(uid, date, patch, { addScreenMins = 0 } = {}) {
  const ref = doc(db, 'habitLogs', `${uid}_${date}`)
  const prevRefs = [1, 2].map((n) => doc(db, 'habitLogs', `${uid}_${shiftDate(date, -n)}`))
  return runTransaction(db, async (tx) => {
    const [cur, p1, p2] = await Promise.all([tx.get(ref), tx.get(prevRefs[0]), tx.get(prevRefs[1])])
    const base = cur.exists() ? cur.data() : { student_id: uid, log_date: date, screen_time_hours: 0, auto_tracked_screen_mins: 0, skipped_meals: false, caffeine_cups: 0, pain_level: 0, painkiller_count: 0, symptoms: [], sleep_hours: null, hydration_liters: null }
    const next = { ...base }
    for (const k of LOG_FIELDS) if (k in patch) next[k] = patch[k]
    if (addScreenMins) next.auto_tracked_screen_mins = Math.min(1440, (base.auto_tracked_screen_mins || 0) + addScreenMins)
    const prev = [p1, p2].filter((s) => s.exists() && s.data().sleep_hours != null).map((s) => s.data())
    next.risk_score = computeRisk(next, prev).score
    next.student_id = uid; next.log_date = date
    next.logged_at = serverTimestamp()
    tx.set(ref, next)
    return { ...next, id: ref.id, logged_at: new Date().toISOString() }
  })
}

export async function getDiary(uid) {
  const qs = await getDocs(query(collection(db, 'diary'), where('student_id', '==', uid)))
  return listOf(qs)
}
export async function setDiary(uid, date, note) {
  const ref = doc(db, 'diary', `${uid}_${date}`)
  if (note) await setDoc(ref, { student_id: uid, log_date: date, note, created_at: serverTimestamp() })
  else await deleteDoc(ref).catch(() => {})
}

/**
 * Derived, minimal docs other roles read instead of raw logs:
 *  flags/{uid}   → warden (meal & severe-pain flags only)
 *  digests/{uid} → parent (weekly averages only)
 *  campusEntries → counselor (anonymous: no name or uid)
 */
export async function publishDerived(student, logs) {
  const circle = await myCareCircle(student.id)
  const ps = student.privacy_settings || {}
  const today = localDate()
  const real = logs.filter((l) => l.sleep_hours != null).sort(byDateAsc)
  const recent = real.filter((l) => l.log_date > shiftDate(today, -14)).reverse()
  let streak = 0
  for (const l of recent) { if (l.skipped_meals) streak++; else break }
  const latest = real.filter((l) => l.log_date >= shiftDate(today, -1)).at(-1)
  await setDoc(doc(db, 'flags', student.id), {
    student_id: student.id, full_name: student.full_name, hostel: student.department_or_hostel || null,
    skipped_streak: streak, latest_pain: latest?.pain_level ?? null, latest_date: latest?.log_date ?? null,
    severe: (latest?.pain_level ?? 0) >= 7, updated_at: serverTimestamp(),
    visible_to: audience(circle, ps, 'meal_flags', 'warden'),
  })
  const week = (from, to) => {
    const w = real.filter((l) => l.log_date >= from && l.log_date <= to)
    const avg = (k) => (w.length ? Math.round((w.reduce((s, l) => s + Number(l[k] || 0), 0) / w.length) * 10) / 10 : null)
    return { days_logged: w.length, avg_sleep: avg('sleep_hours'), avg_pain: avg('pain_level'), avg_hydration: avg('hydration_liters'),
      headache_days: w.filter((l) => l.pain_level >= 4).length, severe_days: w.filter((l) => l.pain_level >= 7).length, skipped_meal_days: w.filter((l) => l.skipped_meals).length }
  }
  const passes = await listMyPasses(student.id)
  const approvedBetween = (from, to) => passes.filter((p) => p.status === 'approved' && p.created_at?.slice(0, 10) >= from && p.created_at?.slice(0, 10) <= to).length
  await setDoc(doc(db, 'digests', student.id), {
    student_id: student.id, full_name: student.full_name, updated_at: serverTimestamp(),
    this_week: { ...week(shiftDate(today, -6), today), passes_approved: approvedBetween(shiftDate(today, -6), today) },
    last_week: { ...week(shiftDate(today, -13), shiftDate(today, -7)), passes_approved: approvedBetween(shiftDate(today, -13), shiftDate(today, -7)) },
    visible_to: audience(circle, ps, 'weekly_digest', 'parent'),
  })
  if (ps?.counselor?.anonymous_aggregate !== false) {
    const cohort = (student.department_or_hostel || '').split(' · ')[0] || 'Unassigned'
    await Promise.all(real.filter((l) => l.log_date > shiftDate(today, -14)).map(async (l) => {
      const anon = await anonId(student.id, l.log_date)
      return setDoc(doc(db, 'campusEntries', `${l.log_date}_${anon}`), {
        date: l.log_date, cohort, sleep: Number(l.sleep_hours), pain: l.pain_level,
        screen: Math.max(Number(l.screen_time_hours || 0), (l.auto_tracked_screen_mins || 0) / 60),
      })
    }))
  }
}

async function anonId(uid, date) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`headstart:${uid}:${date}`))
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------- health passes ----------
const passAudience = (circle, ps, target) =>
  circle.filter((m) => (m.role === target || m.role === 'doctor') && ps?.[m.role]?.health_passes).map((m) => m.member_id)

export async function listMyPasses(uid) {
  const qs = await getDocs(query(collection(db, 'passes'), where('student_id', '==', uid)))
  return listOf(qs).sort(newest('created_at'))
}
export const watchMyPasses = (uid, cb) =>
  onSnapshot(query(collection(db, 'passes'), where('student_id', '==', uid)), (qs) => cb(listOf(qs).sort(newest('created_at'))), () => {})

export function passSummary(logs, latest) {
  const last3 = logs.filter((l) => l.sleep_hours != null && l.log_date >= shiftDate(latest.log_date, -2) && l.log_date <= latest.log_date)
  const ss = last3.filter((l) => l.sleep_hours < 5).length, sk = last3.filter((l) => l.skipped_meals).length
  const parts = []
  if (ss) parts.push(`${ss} day${ss > 1 ? 's' : ''} <5h sleep`)
  if (latest.auto_tracked_screen_mins > 0) parts.push(`${(latest.auto_tracked_screen_mins / 60).toFixed(1)}h verified screen exposure`)
  if (Number(latest.screen_time_hours) > (latest.auto_tracked_screen_mins || 0) / 60) parts.push(`${latest.screen_time_hours}h total screen time (self-reported)`)
  if (sk) parts.push(`${sk} skipped-meal day${sk > 1 ? 's' : ''}`)
  parts.push(`pain ${latest.pain_level}/10`)
  return parts.join(' + ')
}

const code8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()

export async function requestPass(student, { latest, logs, target, note, createdAt }) {
  const circle = await myCareCircle(student.id)
  const ps = student.privacy_settings || {}
  const existing = await listMyPasses(student.id)
  if (!createdAt && existing.some((p) => p.target_role === target && p.status !== 'declined' && Date.now() - new Date(p.created_at) < 864e5))
    throw err('You already have an active pass for this role in the last 24 hours.')
  const code = code8()
  const summary = passSummary(logs, latest)
  const ref = doc(collection(db, 'passes'))
  const pass = {
    student_id: student.id, student_name: student.full_name, student_dept: student.department_or_hostel || null,
    log_id: `${student.id}_${latest.log_date}`, risk_score: latest.risk_score, pain_level: latest.pain_level,
    screen_proof_mins: latest.auto_tracked_screen_mins || 0, verified_trigger_summary: summary,
    target_role: target, request_note: note || null, status: 'pending', verification_code: code,
    approved_by: null, approver_name: null, approved_at: null, expires_at: null, review_note: null,
    created_at: createdAt ? Timestamp.fromDate(createdAt) : serverTimestamp(),
    visible_to: passAudience(circle, ps, target),
  }
  const [f, l = ''] = student.full_name.split(' ')
  const b = writeBatch(db)
  b.set(ref, pass)
  b.set(doc(db, 'passCodes', code), {
    pass_id: ref.id, student_id: student.id, student_name: `${f} ${l[0] || ''}.`, created_at: pass.created_at,
    risk_score: pass.risk_score, pain_level: pass.pain_level, summary, status: 'pending', target_role: target, expires_at: null,
  })
  await b.commit()
  return ref.id
}

export async function withdrawPass(pass) {
  const b = writeBatch(db)
  b.delete(doc(db, 'passes', pass.id))
  b.delete(doc(db, 'passCodes', pass.verification_code))
  await b.commit()
}

export const watchPassesForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'passes'), where('visible_to', 'array-contains', uid)), (qs) => cb(listOf(qs).sort(newest('created_at'))), () => cb([]))

export async function reviewPass(pass, me, status, note) {
  const exp = status === 'approved' ? Timestamp.fromMillis(Date.now() + 864e5) : null
  const b = writeBatch(db)
  b.update(doc(db, 'passes', pass.id), { status, review_note: note || null, approved_by: me.id, approver_name: me.full_name, approved_at: serverTimestamp(), expires_at: exp })
  b.update(doc(db, 'passCodes', pass.verification_code), { status, expires_at: exp })
  await b.commit()
}

export async function verifyPassCode(code) {
  const s = await getDoc(doc(db, 'passCodes', code.trim().toUpperCase()))
  return plain(s)
}

// ---------- live alerts ----------
export const watchMyAlert = (uid, cb) => onSnapshot(doc(db, 'liveAlerts', uid), (s) => cb(plain(s)), () => {})

export async function broadcastStatus(student, type, message) {
  const circle = await myCareCircle(student.id)
  await setDoc(doc(db, 'liveAlerts', student.id), {
    student_id: student.id, student_name: student.full_name, student_dept: student.department_or_hostel || null,
    status_type: type, message: message || null, is_active: true, updated_at: serverTimestamp(),
    ack_by: null, ack_name: null, ack_at: null,
    visible_to: audience(circle, student.privacy_settings, 'live_alerts'),
  })
}
export const clearStatus = (uid) => updateDoc(doc(db, 'liveAlerts', uid), { is_active: false, updated_at: serverTimestamp() }).catch(() => {})

export const watchAlertsForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'liveAlerts'), where('visible_to', 'array-contains', uid)),
    (qs) => cb(Object.fromEntries(listOf(qs).map((a) => [a.student_id, a]))), () => cb({}))

export const acknowledgeAlert = (studentId, me) =>
  updateDoc(doc(db, 'liveAlerts', studentId), { ack_by: me.id, ack_name: me.full_name, ack_at: serverTimestamp() })

// ---------- attacks ----------
export async function listAttacks(studentId) {
  const qs = await getDocs(query(collection(db, 'attacks'), where('student_id', '==', studentId)))
  return listOf(qs).sort(newest('started_at'))
}
export async function startAttack(uid, pain, startedAt) {
  const ref = doc(collection(db, 'attacks'))
  await setDoc(ref, { student_id: uid, started_at: startedAt ? Timestamp.fromDate(startedAt) : serverTimestamp(), ended_at: null, peak_pain: pain, med_taken_at: null, relief: [], helped: null, notes: null })
  return ref.id
}
export const updateAttack = (id, patch) => {
  const p = { ...patch }
  for (const k of ['ended_at', 'med_taken_at']) {
    if (p[k] === 'now') p[k] = serverTimestamp()
    else if (p[k] instanceof Date) p[k] = Timestamp.fromDate(p[k])
  }
  return updateDoc(doc(db, 'attacks', id), p)
}

// ---------- role views ----------
export const watchFlagsForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'flags'), where('visible_to', 'array-contains', uid)), (qs) => cb(listOf(qs)), () => cb([]))
export const watchDigestsForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'digests'), where('visible_to', 'array-contains', uid)), (qs) => cb(listOf(qs)), () => cb([]))

/** Counselor: anonymous campus heatmap; cells with fewer than 3 students are suppressed. */
export async function campusHeatmap(days = 14) {
  const start = shiftDate(localDate(), -(days - 1))
  const qs = await getDocs(query(collection(db, 'campusEntries'), where('date', '>=', start)))
  const groups = {}
  for (const e of listOf(qs)) for (const c of [e.cohort, 'All students']) (groups[`${e.date}|${c}`] ||= []).push(e)
  return Object.entries(groups).filter(([, v]) => v.length >= 3).map(([k, v]) => {
    const [day, cohort] = k.split('|'); const n = v.length
    const avg = (f) => Math.round((v.reduce((s, x) => s + Number(x[f] || 0), 0) / n) * 10) / 10
    return { day, cohort, n, avg_sleep: avg('sleep'), avg_pain: avg('pain'), avg_screen: avg('screen'),
      sleep_deprived_pct: Math.round((100 * v.filter((x) => x.sleep < 6).length) / n), headache_pct: Math.round((100 * v.filter((x) => x.pain >= 4).length) / n) }
  }).sort((a, b) => a.day.localeCompare(b.day))
}

// ---------- WhatsApp help contacts (private to the student) ----------
export async function getContacts(uid) { return (plain(await getDoc(doc(db, 'contacts', uid)))?.list) || [] }
export const saveContacts = (uid, list) => setDoc(doc(db, 'contacts', uid), { list, updated_at: serverTimestamp() })
