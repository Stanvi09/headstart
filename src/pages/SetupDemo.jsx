import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Database, Check, Loader2, AlertTriangle } from 'lucide-react'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth'
import { doc, setDoc, getDoc, deleteDoc, writeBatch, serverTimestamp } from 'firebase/firestore'
import AuthLayout from '../components/AuthLayout'
import { Button } from '../components/ui'
import { auth, db } from '../lib/firebase'
import * as api from '../lib/api'
import { DEMO_PASSWORD } from '../lib/demo'
import { localDate, shiftDate } from '../lib/date'
import { ruleAssess } from '../lib/ollama'

const PEOPLE = [
  ['aarav@headstart.demo', 'Aarav Sharma', 'student', 'CSE · Hostel A, Room 214'],
  ['doctor@headstart.demo', 'Dr. Farah Khan', 'doctor', 'Campus Health Centre'],
  ['professor@headstart.demo', 'Dr. Kavita Menon', 'professor', 'Dept. of Computer Science'],
  ['parent@headstart.demo', 'Sunita Sharma', 'parent', 'Parent'],
  ['friend@headstart.demo', 'Vikram Joshi', 'friend', 'Hostel A, Room 214'],
]
const CIRCLE = ['doctor@headstart.demo', 'professor@headstart.demo', 'parent@headstart.demo', 'friend@headstart.demo']

// deterministic pseudo-random numbers so the demo looks the same every time
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const r1 = (x) => Math.round(x * 10) / 10

function dayLog(k, d, rand) {
  const exam = d >= 2 && d <= 6
  let sl = r1((exam ? 4.6 : 7.0) + rand() * 1.8 - (k % 3) * 0.35)
  let sc = r1((exam ? 5.4 : 3.0) + rand() * 2.0)
  let au = Math.round(sc * 60 * (0.55 + rand() * 0.3))
  let hy = Math.round((1.2 + rand() * 1.6) * 4) / 4
  let sk = rand() < (exam ? 0.55 : 0.15)
  let caf = Math.floor(rand() * (exam ? 5 : 3))
  let pain = Math.max(0, Math.min(10, Math.round((sl < 5 ? 3 : 0) + (sc > 4 ? 2 : 0) + (sk ? 2 : 0) + (hy < 1.5 ? 1 : 0) + rand() * 2.5 - 0.8)))
  let pk = pain >= 6 ? 1 + (rand() > 0.4 ? 1 : 0) : pain >= 4 ? (rand() > 0.5 ? 1 : 0) : 0
  let sym = pain >= 6 ? ['light_sensitivity', 'nausea'] : pain >= 4 ? ['light_sensitivity'] : []
  if ((k === 0 && d <= 2) || ((k === 1 || k === 2) && d === 0)) { // Aarav: clear high-risk story over the last 3 days
    sl = k === 0 ? r1(4.1 + d * 0.2) : 4.4; sc = 6.2; au = k === 0 ? 335 : 290; sk = true; caf = 4; hy = 1.1
    pain = k === 0 ? (d === 0 ? 7 : 5) : 6; pk = d === 0 ? 2 : 1; sym = ['light_sensitivity', 'nausea', 'neck_pain']
  }
  return { sleep_hours: sl, screen_time_hours: sc, auto_tracked_screen_mins: au, hydration_liters: hy, skipped_meals: sk, caffeine_cups: caf, pain_level: pain, painkiller_count: pk, symptoms: sym }
}

async function login(email) {
  try { return (await createUserWithEmailAndPassword(auth, email, DEMO_PASSWORD)).user }
  catch (e) { if (e.code === 'auth/email-already-in-use') return (await signInWithEmailAndPassword(auth, email, DEMO_PASSWORD)).user; throw e }
}

export default function SetupDemo() {
  const [steps, setSteps] = useState([])
  const [state, setState] = useState('idle')
  const log = (t) => setSteps((s) => [...s, t])

  const run = async () => {
    setState('running'); setSteps([])
    try {
      const uids = {}
      for (const [email, name, role, dept] of PEOPLE) {
        const u = await login(email)
        uids[email] = u.uid
        const ref = doc(db, 'users', u.uid)
        const exists = (await getDoc(ref)).exists()
        const b = writeBatch(db)
        b.set(ref, { full_name: name, email, role, department_or_hostel: dept, privacy_settings: api.DEFAULT_PRIVACY, ...(exists ? {} : { created_at: serverTimestamp() }) }, { merge: true })
        b.set(doc(db, 'emailIndex', email), { uid: u.uid, role, full_name: name })
        await b.commit()
        log(`Account ready: ${name}`)
      }
      const today = localDate()
      const [email, name] = PEOPLE[0]
      await signInWithEmailAndPassword(auth, email, DEMO_PASSWORD)
      const uid = uids[email]
      let profile = await api.getProfile(uid)
      // care circle: exactly doctor, professor, parent, friend
      for (const m of await api.myCareCircle(uid)) if (!CIRCLE.includes(m.email)) await api.removeCareLink(m.link_id).catch(() => {})
      for (const me of CIRCLE) {
        const p = PEOPLE.find((x) => x[0] === me)
        await setDoc(doc(db, 'careLinks', `${uid}_${uids[me]}`), { student_id: uid, member_id: uids[me], member_role: p[2], member_name: p[1], member_email: me, student_name: name, created_at: serverTimestamp() })
      }
      log('Care circle: doctor, professor, parent, friend')
      for (const a of await api.listAttacks(uid)) await deleteDoc(doc(db, 'attacks', a.id)).catch(() => {})
      const rand = rng(42)
      const logs = []
      for (let d = 13; d >= 0; d--) logs.push(await api.upsertLog(uid, shiftDate(today, -d), dayLog(0, d, rand)))
      log('14 days of check-ins')
      await api.setDiary(uid, shiftDate(today, -1), 'Pulled a late night for the DBMS project. Lab lights were really harsh.')
      await api.setDiary(uid, today, 'Woke up with throbbing on the left side. Skipped breakfast again.')
      for (const [daysAgo, hrs, peak, help, note] of [[9, 4, 6, 'dark_room', 'Started in the lab after 3 hours on the monitor.'], [5, 6, 8, 'medicine', 'Exam week, slept 4 hours.'], [1, 3, 7, 'water', null]]) {
        const start = new Date(Date.now() - daysAgo * 864e5 - 5 * 36e5)
        const id = await api.startAttack(uid, peak, start)
        await api.updateAttack(id, { ended_at: new Date(start.getTime() + hrs * 36e5), med_taken_at: new Date(start.getTime() + 36e5), relief: ['dark_room', 'water', 'medicine'], helped: help, notes: note })
      }
      await api.saveContacts(uid, [
        { id: 'c1', name: 'Amma (Sunita)', relation: 'Family', phone: '+91 98450 00001', alerts: true },
        { id: 'c2', name: 'Vikram', relation: 'Friend', phone: '+91 98450 00002', alerts: true },
      ])
      await api.publishDerived(profile, logs)

      // ---- episode reports ----
      const docId = uids['doctor@headstart.demo'], profId = uids['professor@headstart.demo']
      const existing = await api.listMyCases(uid)
      for (const c of existing.filter((x) => x.status === 'awaiting_doctor')) await api.withdrawCase(c)
      let pastCase = existing.find((x) => x.status === 'certified')
      if (!pastCase) {
        const onset = new Date(Date.now() - 5 * 864e5 - 9 * 36e5)
        const report = { pain_level: 8, onset: onset.toISOString(), duration_hours: 9, symptoms: ['light_sensitivity', 'nausea', 'sound_sensitivity'], red_flags: [],
          pain_points: 'Could not look at a screen at all, vomited once, missed the morning lab.', notes: 'Took my prescribed sumatriptan at 9 AM, helped a bit.' }
        const schedule = [{ id: api.newItemId(), course: 'CS305 Operating Systems', type: 'lab', title: 'Lab 6: process scheduling viva', due: shiftDate(today, -4), professor_id: profId }]
        const context = api.weekContext(logs, shiftDate(today, -5))
        const ai = ruleAssess({ ...report, context })
        await api.submitCase(profile, { report, schedule, ai, doctorId: docId, context, createdAt: new Date(onset.getTime() + 2 * 36e5) })
        pastCase = (await api.listMyCases(uid)).find((x) => x.status === 'awaiting_doctor')
        log('Past report filed (5 days ago)')
      }
      const report = { pain_level: 7, onset: new Date(Date.now() - 3 * 36e5).toISOString(), duration_hours: 3, symptoms: ['light_sensitivity', 'nausea', 'neck_pain'], red_flags: [],
        pain_points: 'Throbbing behind my left eye, can’t look at the laptop, felt sick in the lab.', notes: 'Slept about 4 hours for three nights because of the DBMS project. Took paracetamol at 8 AM.' }
      const schedule = [
        { id: api.newItemId(), course: 'CS301 DBMS', type: 'assignment', title: 'Mini-project submission', due: shiftDate(today, 1), professor_id: profId },
        { id: api.newItemId(), course: 'CS302 Computer Networks', type: 'quiz', title: 'Quiz 3', due: shiftDate(today, 2), professor_id: profId },
      ]
      const context = api.weekContext(logs)
      await api.submitCase(profile, { report, schedule, ai: ruleAssess({ ...report, schedule, context }), doctorId: docId, context, createdAt: new Date(Date.now() - 35 * 6e4) })
      await api.broadcastStatus(profile, 'Photophobia / Needs Quiet', 'Lying down in the room, please keep lights off.')
      const openCase = (await api.listMyCases(uid)).find((x) => x.status === 'awaiting_doctor' && x.report.pain_level === 7)
      for (const u of await new Promise((res) => { const un = api.watchMyUpdates(uid, (l) => { un(); res(l) }) })) await deleteDoc(doc(db, 'symptomUpdates', u.id)).catch(() => {})
      if (openCase) await api.sendSymptomUpdate(profile, { doctorId: docId, caseId: openCase.id, pain_level: 8, symptoms: ['light_sensitivity', 'nausea'], trend: 'worse', note: 'Vomited once after lunch, paracetamol hasn’t helped.' })
      log('New report waiting for the doctor; parent and friend alerted')

      // doctor certifies the past report; professor gives a retest
      if (pastCase?.status === 'awaiting_doctor') {
        await signInWithEmailAndPassword(auth, 'doctor@headstart.demo', DEMO_PASSWORD)
        const doctor = await api.getProfile(docId)
        await api.reviewCase(pastCase, doctor, { decision: 'certify', severity: 'severe', rest_days: 2, notes: 'Rest in a dark room, keep fluids up, and see me if attacks keep coming in exam weeks.', remark: 'Recommend a retest for practical work missed.' }, { asOf: shiftDate(today, -5) })
        await signInWithEmailAndPassword(auth, 'professor@headstart.demo', DEMO_PASSWORD)
        const prof = await api.getProfile(profId)
        const cert = await new Promise((res) => { const un = api.watchCertificatesForProfessor(profId, (l) => { if (l.length) { un(); res(l.find((c) => c.id === pastCase.id)) } }) })
        if (cert) await api.decideItem(cert, prof, cert.items[0].id, { action: 'retest', new_date: shiftDate(today, -1), note: 'Viva rescheduled, 3 PM in Systems Lab 3.' })
        log('Doctor certified the past report; professor granted a retest')
      }
      await api.signOut()
      setState('done')
    } catch (e) {
      log(`Error: ${api.friendly(e)} (${e.code || 'unknown'})`)
      setState('error')
      await api.signOut().catch(() => {})
    }
  }

  return (
    <AuthLayout title="Set up demo data" subtitle="Creates the 5 demo portals (student, doctor, professor, parent, friend) with password HeadStart@2026, 14 days of check-ins, and episode reports at different stages. Safe to run again.">
      <Button size="lg" icon={state === 'running' ? undefined : Database} loading={state === 'running'} onClick={run} disabled={state === 'running'} className="w-full">
        {state === 'done' ? 'Run again' : 'Create demo accounts & data'}
      </Button>
      <ul className="mt-5 space-y-1.5 text-sm">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2">
            {s.startsWith('Error') ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-danger" /> : <Check size={15} className="mt-0.5 shrink-0 text-ok" />}
            <span className={s.startsWith('Error') ? 'text-danger' : 'text-muted'}>{s}</span>
          </li>
        ))}
        {state === 'running' && <li className="flex items-center gap-2 text-muted"><Loader2 size={15} className="animate-spin" /> Working… this takes about 30 seconds.</li>}
      </ul>
      {state === 'done' && <Link to="/login" className="mt-5 inline-block font-semibold text-brand hover:underline">Done. Go to Sign In →</Link>}
    </AuthLayout>
  )
}
