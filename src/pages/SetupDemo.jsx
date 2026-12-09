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

const PEOPLE = [
  ['aarav@headstart.demo', 'Aarav Sharma', 'student', 'CSE · Hostel A, Room 214'],
  ['diya@headstart.demo', 'Diya Patel', 'student', 'CSE · Hostel B, Room 108'],
  ['rohan@headstart.demo', 'Rohan Iyer', 'student', 'CSE · Hostel A, Room 220'],
  ['meera@headstart.demo', 'Meera Nair', 'student', 'ECE · Hostel B, Room 112'],
  ['kabir@headstart.demo', 'Kabir Singh', 'student', 'ECE · Hostel A, Room 216'],
  ['ananya@headstart.demo', 'Ananya Rao', 'student', 'ECE · Hostel B, Room 115'],
  ['professor@headstart.demo', 'Dr. Kavita Menon', 'professor', 'Dept. of Computer Science'],
  ['lab@headstart.demo', 'Suresh Kumar', 'lab_assistant', 'Systems Lab 3'],
  ['doctor@headstart.demo', 'Dr. Farah Khan', 'doctor', 'Campus Health Centre'],
  ['roommate@headstart.demo', 'Vikram Joshi', 'roommate', 'Hostel A, Room 214'],
  ['warden@headstart.demo', 'Prakash Reddy', 'warden', 'Hostel A & B'],
  ['parent@headstart.demo', 'Sunita Sharma', 'parent', null],
  ['counselor@headstart.demo', 'Dr. Neha Gupta', 'counselor', 'Student Wellness Cell'],
]
const CIRCLES = {
  'aarav@headstart.demo': ['professor', 'lab', 'doctor', 'roommate', 'warden', 'parent'],
  'diya@headstart.demo': ['professor', 'lab', 'doctor', 'warden'],
  'rohan@headstart.demo': ['professor', 'lab', 'doctor', 'roommate', 'warden'],
  'meera@headstart.demo': ['professor', 'lab', 'warden'],
  'kabir@headstart.demo': ['lab', 'roommate', 'warden'],
  'ananya@headstart.demo': ['doctor', 'warden'],
}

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
  if ((k === 0 && d <= 2) || ((k === 1 || k === 2) && d === 0)) { // Aarav: clear high-risk story; Diya & Rohan qualify for passes today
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
      const students = PEOPLE.filter((p) => p[2] === 'student')
      const byShort = Object.fromEntries(PEOPLE.map(([e]) => [e.split('@')[0], e]))
      for (const [k, [email, name]] of students.entries()) {
        await signInWithEmailAndPassword(auth, email, DEMO_PASSWORD)
        const uid = uids[email]
        let profile = await api.getProfile(uid)
        // care circle
        for (const m of CIRCLES[email]) {
          const me = byShort[m]; const p = PEOPLE.find((x) => x[0] === me)
          await setDoc(doc(db, 'careLinks', `${uid}_${uids[me]}`), { student_id: uid, member_id: uids[me], member_role: p[2], member_name: p[1], member_email: me, student_name: name, created_at: serverTimestamp() })
        }
        // clear old demo passes & attacks
        for (const p of await api.listMyPasses(uid)) await api.withdrawPass(p).catch(() => {})
        for (const a of await api.listAttacks(uid)) await deleteDoc(doc(db, 'attacks', a.id)).catch(() => {})
        // 14 days of logs (oldest first so the 3-day streak is computed correctly)
        const rand = rng(42 + k)
        const logs = []
        for (let d = 13; d >= 0; d--) logs.push(await api.upsertLog(uid, shiftDate(today, -d), dayLog(k, d, rand)))
        log(`${name}: 14 days of check-ins`)
        if (k === 0) {
          await api.setDiary(uid, shiftDate(today, -1), 'Pulled a late night for the DBMS project. Lab lights were really harsh.')
          await api.setDiary(uid, today, 'Woke up with throbbing on the left side. Skipped breakfast again.')
          for (const [daysAgo, hrs, peak, help, note] of [[9, 4, 6, 'dark_room', 'Started in the lab after 3 hours on the monitor.'], [4, 6, 8, 'medicine', 'Exam week, slept 4 hours.'], [1, 3, 7, 'water', null]]) {
            const start = new Date(Date.now() - daysAgo * 864e5 - 5 * 36e5)
            const id = await api.startAttack(uid, peak, start)
            await api.updateAttack(id, { ended_at: new Date(start.getTime() + hrs * 36e5), med_taken_at: new Date(start.getTime() + 36e5), relief: ['dark_room', 'water', 'medicine'], helped: help, notes: note })
          }
          await api.saveContacts(uid, [
            { id: 'c1', name: 'Amma (Sunita)', relation: 'Family', phone: '+91 98450 00001', alerts: true },
            { id: 'c2', name: 'Vikram', relation: 'Friend', phone: '+91 98450 00002', alerts: true },
          ])
        }
        if (k === 1) {
          const start = new Date(Date.now() - 5 * 864e5 - 4 * 36e5)
          const id = await api.startAttack(uid, 6, start)
          await api.updateAttack(id, { ended_at: new Date(start.getTime() + 3 * 36e5), relief: ['rest', 'water'], helped: 'rest' })
        }
        const latest = logs.at(-1)
        if (k === 0) await api.requestPass(profile, { latest, logs, target: 'professor', note: 'Requesting 24h extension on the DBMS mini-project (due tomorrow 9 AM).', createdAt: new Date(Date.now() - 35 * 6e4) })
        if (k === 1) await api.requestPass(profile, { latest, logs, target: 'professor', note: 'Quiz 3 re-attempt if possible.', createdAt: new Date(Date.now() - 3 * 36e5) })
        if (k === 2) await api.requestPass(profile, { latest, logs, target: 'lab_assistant', note: 'Need a low-brightness workstation and 15 extra minutes.', createdAt: new Date(Date.now() - 2 * 36e5) })
        if (k === 0) await api.broadcastStatus(profile, 'Photophobia / Needs Quiet', 'Lying down in the room, please keep lights off.')
        else if (k === 2) await api.broadcastStatus(profile, 'Needs Water', 'In Systems Lab 3, forgot my bottle.')
        else if (k === 3) await api.broadcastStatus(profile, 'Severe Pain', 'Leaving the lab early.')
        else await api.clearStatus(uid)
        profile = await api.getProfile(uid)
        await api.publishDerived(profile, logs)
        log(`${name}: circle, passes, status & summaries`)
      }
      // professor approves Diya's pass; roommate responds to Rohan
      await signInWithEmailAndPassword(auth, 'professor@headstart.demo', DEMO_PASSWORD)
      const prof = await api.getProfile(uids['professor@headstart.demo'])
      const diyaPass = (await new Promise((res) => { const un = api.watchPassesForMe(prof.id, (l) => { un(); res(l) }) })).find((p) => p.student_id === uids['diya@headstart.demo'])
      if (diyaPass) await api.reviewPass(diyaPass, prof, 'approved', 'Take the quiz Friday at 2 PM in my cabin.')
      await signInWithEmailAndPassword(auth, 'roommate@headstart.demo', DEMO_PASSWORD)
      await api.acknowledgeAlert(uids['rohan@headstart.demo'], await api.getProfile(uids['roommate@headstart.demo'])).catch(() => {})
      await api.signOut()
      log('Professor approved a pass; roommate responded to an alert')
      setState('done')
    } catch (e) {
      log(`Error: ${api.friendly(e)} (${e.code || 'unknown'})`)
      setState('error')
      await api.signOut().catch(() => {})
    }
  }

  return (
    <AuthLayout title="Set up demo data" subtitle="Creates 13 demo accounts (password HeadStart@2026) with 14 days of realistic data in your Firebase project. Safe to run again to refresh the dates.">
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
        {state === 'running' && <li className="flex items-center gap-2 text-muted"><Loader2 size={15} className="animate-spin" /> Working… this takes about a minute.</li>}
      </ul>
      {state === 'done' && <Link to="/login" className="mt-5 inline-block font-semibold text-brand hover:underline">Done. Go to Sign In →</Link>}
    </AuthLayout>
  )
}
