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
  doctor: { habit_logs: true, diary: false, live_alerts: true },
  professor: {},
  parent: { case_alerts: true, live_alerts: true, weekly_digest: true },
  friend: { case_alerts: true, live_alerts: true },
}
const ROLE_SET = ['student', 'doctor', 'professor', 'parent', 'friend']
const SUPPORTERS = ['parent', 'friend']
/** Parents and friends allowed to receive episode alerts. */
const supporterIds = (circle, ps) => circle.filter((m) => SUPPORTERS.includes(m.role) && ps?.[m.role]?.case_alerts).map((m) => m.member_id)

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
  if (m.role === 'student') throw err('That account is registered as a student. Friends should register with the Friend portal.')
  if (!ROLE_SET.includes(m.role)) throw err('That account uses a role HeadStart no longer supports. Ask them to register as Doctor, Professor, Parent or Friend.')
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
  const digRef = doc(db, 'digests', student.id)
  jobs.push(getDoc(digRef).then((s) => s.exists() && updateDoc(digRef, { visible_to: audience(circle, ps, 'weekly_digest', 'parent') })))
  const supporters = supporterIds(circle, ps)
  for (const c of await listMyCases(student.id)) jobs.push(updateDoc(doc(db, 'caseAlerts', c.id), { visible_to: supporters }).catch(() => {}))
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

/** Weekly digest for parents / friends who were allowed it: averages only, never raw logs. */
export async function publishDerived(student, logs) {
  const circle = await myCareCircle(student.id)
  const ps = student.privacy_settings || {}
  const today = localDate()
  const real = logs.filter((l) => l.sleep_hours != null).sort(byDateAsc)
  const week = (from, to) => {
    const w = real.filter((l) => l.log_date >= from && l.log_date <= to)
    const avg = (k) => (w.length ? Math.round((w.reduce((s, l) => s + Number(l[k] || 0), 0) / w.length) * 10) / 10 : null)
    return { days_logged: w.length, avg_sleep: avg('sleep_hours'), avg_pain: avg('pain_level'), avg_hydration: avg('hydration_liters'),
      headache_days: w.filter((l) => l.pain_level >= 4).length, severe_days: w.filter((l) => l.pain_level >= 7).length, skipped_meal_days: w.filter((l) => l.skipped_meals).length }
  }
  const cases = await listMyCases(student.id)
  const certifiedBetween = (from, to) => cases.filter((c) => c.status === 'certified' && c.created_at?.slice(0, 10) >= from && c.created_at?.slice(0, 10) <= to).length
  await setDoc(doc(db, 'digests', student.id), {
    student_id: student.id, full_name: student.full_name, updated_at: serverTimestamp(),
    this_week: { ...week(shiftDate(today, -6), today), certificates: certifiedBetween(shiftDate(today, -6), today) },
    last_week: { ...week(shiftDate(today, -13), shiftDate(today, -7)), certificates: certifiedBetween(shiftDate(today, -13), shiftDate(today, -7)) },
    visible_to: audience(circle, ps, 'weekly_digest', 'parent'),
  })
}

/** 7-day snapshot attached to an episode report so the doctor sees context without extra permissions. */
export function weekContext(logs, today = localDate()) {
  const w = logs.filter((l) => l.sleep_hours != null && l.log_date > shiftDate(today, -7) && l.log_date <= today)
  const avg = (f) => (w.length ? Math.round((w.reduce((s, l) => s + f(l), 0) / w.length) * 10) / 10 : null)
  const latest = [...w].sort(byDateAsc).at(-1)
  return {
    days_logged: w.length,
    avg_sleep: avg((l) => Number(l.sleep_hours)),
    avg_screen: avg((l) => Math.max(Number(l.screen_time_hours || 0), (l.auto_tracked_screen_mins || 0) / 60)),
    headache_days: w.filter((l) => l.pain_level >= 4).length,
    severe_days: w.filter((l) => l.pain_level >= 7).length,
    painkiller_days: w.filter((l) => l.painkiller_count > 0).length,
    skipped_meal_days: w.filter((l) => l.skipped_meals).length,
    latest_risk: latest?.risk_score ?? null,
  }
}

/*
 * ---------- episode cases: the core HeadStart pipeline ----------
 *  1. Student files a report (symptoms, schedule, pain points). Ollama estimates severity + writes a short report.
 *     → cases/{id}        full report, readable by the student and the chosen doctor only
 *     → caseAlerts/{id}   short alert for parents / friends (severity + how to help)
 *  2. Doctor reviews, confirms or changes the severity, and issues (or declines) a medical certificate.
 *     → certificates/{id} what professors see: severity, rest period, affected deadlines. No symptoms.
 *     → certCodes/{code}  minimal summary so anyone holding the PDF code can check it is genuine
 *  3. Each professor decides per deadline: extend it, grant a retest, or decline.
 */
const code8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
export const newItemId = () => 'i' + [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 9)

export async function listMyCases(uid) {
  const qs = await getDocs(query(collection(db, 'cases'), where('student_id', '==', uid)))
  return listOf(qs).sort(newest('created_at'))
}
export const watchMyCases = (uid, cb) =>
  onSnapshot(query(collection(db, 'cases'), where('student_id', '==', uid)), (qs) => cb(listOf(qs).sort(newest('created_at'))), () => cb([]))
export const watchCasesForDoctor = (uid, cb) =>
  onSnapshot(query(collection(db, 'cases'), where('doctor_id', '==', uid)), (qs) => cb(listOf(qs).sort(newest('created_at'))), () => cb([]))

/**
 * report: { symptoms, red_flags, pain_level, onset, duration_hours, pain_points, notes }
 * schedule: [{ id, course, type, title, due, professor_id|null, professor_name }]
 */
export async function submitCase(student, { report, schedule, ai, doctorId, context, createdAt }) {
  const circle = await myCareCircle(student.id)
  const doctor = circle.find((m) => m.member_id === doctorId && m.role === 'doctor')
  if (!doctor) throw err('Pick a doctor from your care circle. Add one under Care circle first.')
  const profs = new Set(circle.filter((m) => m.role === 'professor').map((m) => m.member_id))
  const items = schedule.map((s) => ({
    id: s.id || newItemId(), course: s.course.trim(), type: s.type, title: s.title.trim(), due: s.due,
    professor_id: profs.has(s.professor_id) ? s.professor_id : null,
    professor_name: s.professor_name || circle.find((m) => m.member_id === s.professor_id)?.full_name || null,
  }))
  const ts = createdAt ? Timestamp.fromDate(createdAt) : serverTimestamp()
  const ref = doc(collection(db, 'cases'))
  const b = writeBatch(db)
  b.set(ref, {
    student_id: student.id, student_name: student.full_name, student_dept: student.department_or_hostel || null,
    doctor_id: doctor.member_id, doctor_name: doctor.full_name,
    report, schedule: items, professor_ids: [...new Set(items.map((i) => i.professor_id).filter(Boolean))],
    context: context || null, ai, status: 'awaiting_doctor', review: null, certificate: null, reviewed_at: null, created_at: ts,
  })
  b.set(doc(db, 'caseAlerts', ref.id), {
    case_id: ref.id, student_id: student.id, student_name: student.full_name, doctor_id: doctor.member_id, doctor_name: doctor.full_name,
    ai_severity: ai.severity, pain_level: report.pain_level, red_flags: (report.red_flags || []).length > 0,
    status: 'awaiting_doctor', confirmed_severity: null, rest_days: null, reviewed_at: null,
    ack_by: null, ack_name: null, ack_at: null, created_at: ts,
    visible_to: supporterIds(circle, student.privacy_settings),
  })
  await b.commit()
  return ref.id
}

/** Student can withdraw a report until the doctor has reviewed it. */
export async function withdrawCase(c) {
  const b = writeBatch(db)
  b.delete(doc(db, 'caseAlerts', c.id))
  b.delete(doc(db, 'cases', c.id))
  await b.commit()
}

/** Doctor: decision 'certify' | 'decline'. */
export async function reviewCase(c, me, { decision, severity, rest_days, notes, remark }, { asOf } = {}) {
  const today = asOf || localDate()
  const review = { decision, severity, rest_days: Number(rest_days) || 0, notes: notes || null, remark: remark || null, by: me.id, by_name: me.full_name }
  const b = writeBatch(db)
  const caseRef = doc(db, 'cases', c.id)
  if (decision === 'certify') {
    const code = code8()
    const days = Math.max(1, review.rest_days)
    const cert = {
      case_id: c.id, student_id: c.student_id, student_name: c.student_name, student_dept: c.student_dept || null,
      doctor_id: me.id, doctor_name: me.full_name, severity, rest_days: review.rest_days,
      valid_from: today, valid_until: shiftDate(today, days - 1), remark: review.remark, code,
      items: c.schedule || [], professor_ids: c.professor_ids || [], decisions: {}, issued_at: serverTimestamp(),
    }
    b.update(caseRef, { status: 'certified', review, reviewed_at: serverTimestamp(), certificate: { code, valid_from: cert.valid_from, valid_until: cert.valid_until } })
    b.set(doc(db, 'certificates', c.id), cert)
    const [f, l = ''] = c.student_name.split(' ')
    b.set(doc(db, 'certCodes', code), {
      certificate_id: c.id, student_id: c.student_id, student_name: `${f} ${l[0] || ''}.`.trim(), doctor_name: me.full_name,
      severity, rest_days: review.rest_days, valid_from: cert.valid_from, valid_until: cert.valid_until, issued_at: serverTimestamp(),
    })
  } else {
    b.update(caseRef, { status: 'declined', review, reviewed_at: serverTimestamp() })
  }
  b.update(doc(db, 'caseAlerts', c.id), {
    status: decision === 'certify' ? 'certified' : 'declined',
    confirmed_severity: severity, rest_days: review.rest_days, reviewed_at: serverTimestamp(),
  })
  await b.commit()
}

export const watchMyCertificates = (uid, cb) =>
  onSnapshot(query(collection(db, 'certificates'), where('student_id', '==', uid)), (qs) => cb(listOf(qs).sort(newest('issued_at'))), () => cb([]))
export const watchCertificatesForProfessor = (uid, cb) =>
  onSnapshot(query(collection(db, 'certificates'), where('professor_ids', 'array-contains', uid)), (qs) => cb(listOf(qs).sort(newest('issued_at'))), () => cb([]))

/** Professor: action 'extend' | 'retest' | 'declined' for one of their deadlines on a certificate. */
export async function decideItem(cert, me, itemId, { action, new_date, note }) {
  await updateDoc(doc(db, 'certificates', cert.id), {
    [`decisions.${me.id}.${itemId}`]: { action, new_date: action === 'declined' ? null : new_date || null, note: note || null, by_name: me.full_name, decided_at: new Date().toISOString() },
  })
}

export async function verifyCertCode(code) {
  return plain(await getDoc(doc(db, 'certCodes', code.trim().toUpperCase())))
}

export const watchCaseAlertsForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'caseAlerts'), where('visible_to', 'array-contains', uid)), (qs) => cb(listOf(qs).sort(newest('created_at'))), () => cb([]))
export const ackCaseAlert = (caseId, me) =>
  updateDoc(doc(db, 'caseAlerts', caseId), { ack_by: me.id, ack_name: me.full_name, ack_at: serverTimestamp() })

// ---------- live symptom updates: patient → doctor ----------
/** trend: 'better' | 'same' | 'worse'. caseId links the update to an episode report (optional). */
export async function sendSymptomUpdate(student, { doctorId, caseId, pain_level, symptoms, trend, note }) {
  const circle = await myCareCircle(student.id)
  const doctor = circle.find((m) => m.member_id === doctorId && m.role === 'doctor')
  if (!doctor) throw err('Pick a doctor from your care circle first.')
  const ref = doc(collection(db, 'symptomUpdates'))
  await setDoc(ref, {
    student_id: student.id, student_name: student.full_name, doctor_id: doctor.member_id, doctor_name: doctor.full_name,
    case_id: caseId || null, pain_level: Number(pain_level) || 0, symptoms: symptoms || [], trend: trend || 'same',
    note: note?.trim() || null, seen_at: null, created_at: serverTimestamp(),
  })
  return ref.id
}
const byCreatedDesc = (qs) => listOf(qs).sort(newest('created_at'))
export const watchMyUpdates = (uid, cb) =>
  onSnapshot(query(collection(db, 'symptomUpdates'), where('student_id', '==', uid)), (qs) => cb(byCreatedDesc(qs)), () => cb([]))
export const watchUpdatesForDoctor = (uid, cb) =>
  onSnapshot(query(collection(db, 'symptomUpdates'), where('doctor_id', '==', uid)), (qs) => cb(byCreatedDesc(qs)), () => cb([]))
export const markUpdatesSeen = (ids) => Promise.all(ids.map((id) => updateDoc(doc(db, 'symptomUpdates', id), { seen_at: serverTimestamp() }).catch(() => {})))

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
export const watchDigestsForMe = (uid, cb) =>
  onSnapshot(query(collection(db, 'digests'), where('visible_to', 'array-contains', uid)), (qs) => cb(listOf(qs)), () => cb([]))

// ---------- WhatsApp help contacts (private to the student) ----------
export async function getContacts(uid) { return (plain(await getDoc(doc(db, 'contacts', uid)))?.list) || [] }
export const saveContacts = (uid, list) => setDoc(doc(db, 'contacts', uid), { list, updated_at: serverTimestamp() })
