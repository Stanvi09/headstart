import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { localDate, fmtMins } from '../lib/date'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

/**
 * Auto screen-time tracking (Page Visibility API + activity/idle detection).
 * Counts time while this tab is visible AND the user interacted in the last 5 minutes,
 * then syncs whole minutes to Supabase via the add_screen_minutes() RPC.
 */
const Ctx = createContext(null)
const TICK_S = 15
const IDLE_MS = 5 * 60 * 1000
const DEFAULT_SETTINGS = {
  dailyLimitHours: 4, breakEveryMins: 45, glowEnabled: true, waterEveryMins: 0, checkinReminder: true,
  dimLevel: 0, warmFilter: false, autoDim: true, lockOnLimit: true, limitAlerts: true,
}

export function notify(title, body) {
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: '/icon-192.png' }) } catch { /* unsupported */ }
}

const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v) } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

export function ScreenTimeProvider({ children }) {
  const { user, profile } = useAuth()
  const toast = useToast()
  const uid = user?.uid || profile?.id
  const isStudent = profile?.role === 'student'

  const [consent, setConsentState] = useState(null) // 'granted' | 'declined' | null
  const [settings, setSettingsState] = useState(DEFAULT_SETTINGS)
  const [todayMins, setTodayMins] = useState(0)
  const [continuousMins, setContinuousMins] = useState(0)
  const [glow, setGlow] = useState(null) // { reason, message }
  const [lastSync, setLastSync] = useState(null)
  const [manualMins, setManualMins] = useState(0) // phone/laptop total entered by the student
  const [lock, setLockState] = useState({ graceUntil: 0, breakEndsAt: 0, overrides: 0, day: '' })
  const [locked, setLocked] = useState(false)

  const secs = useRef(0), pending = useRef(0), cont = useRef(0)
  const lastInput = useRef(Date.now()), lastActive = useRef(Date.now())
  const snoozeUntil = useRef(Date.now() + 2 * 60000), serverMins = useRef(0), day = useRef(localDate())

  // load per-user state
  useEffect(() => {
    if (!uid || !isStudent) return
    setConsentState(read(`hs_consent_${uid}`, null))
    setSettingsState({ ...DEFAULT_SETTINGS, ...read(`hs_st_settings_${uid}`, {}) })
    const ls = read(`hs_lock_${uid}`, null)
    // A session that starts already over the limit gets a 10-minute warning before the lock.
    setLockState(ls && ls.day === localDate() ? ls : { graceUntil: Date.now() + 10 * 60000, breakEndsAt: 0, overrides: 0, day: localDate(), fresh: true })
    day.current = localDate()
    const saved = read(`hs_st_${uid}_${day.current}`, { secs: 0, pending: 0 })
    secs.current = saved.secs; pending.current = saved.pending
    setTodayMins(Math.round(saved.secs / 60))
    api.getLogs(uid).then((logs) => {
      serverMins.current = logs.find((l) => l.log_date === day.current)?.auto_tracked_screen_mins || 0
      setTodayMins((m) => Math.max(m, serverMins.current))
    }).catch(() => {})
  }, [uid, isStudent])

  const setConsent = (v) => { setConsentState(v); write(`hs_consent_${uid}`, v) }
  const setSettings = (patch) => setSettingsState((s) => { const n = { ...s, ...patch }; write(`hs_st_settings_${uid}`, n); return n })

  // activity listeners
  useEffect(() => {
    const mark = () => { lastInput.current = Date.now() }
    const evs = ['mousemove', 'keydown', 'scroll', 'pointerdown', 'wheel', 'touchstart']
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    document.addEventListener('visibilitychange', mark)
    return () => { evs.forEach((e) => window.removeEventListener(e, mark)); document.removeEventListener('visibilitychange', mark) }
  }, [])

  // Batches whole minutes and syncs every ~3 minutes (keeps Firestore writes low on the free plan).
  const sync = useCallback(async (force = false) => {
    if (!uid || pending.current < (force ? 60 : 180)) return
    const delta = Math.min(30, Math.floor(pending.current / 60))
    try {
      const row = await api.upsertLog(uid, day.current, {}, { addScreenMins: delta })
      pending.current -= delta * 60
      serverMins.current = row.auto_tracked_screen_mins
      setLastSync(new Date())
      setTodayMins(Math.max(Math.round(secs.current / 60), row.auto_tracked_screen_mins))
      write(`hs_st_${uid}_${day.current}`, { secs: secs.current, pending: pending.current })
    } catch { /* offline: keep pending and retry */ }
  }, [uid])
  useEffect(() => {
    const flush = () => { if (document.visibilityState === 'hidden') sync(true) }
    document.addEventListener('visibilitychange', flush)
    return () => document.removeEventListener('visibilitychange', flush)
  }, [sync])

  // main tracking loop
  useEffect(() => {
    if (!uid || !isStudent || consent !== 'granted') return
    const t = setInterval(() => {
      const now = Date.now()
      const today = localDate()
      if (today !== day.current) { day.current = today; secs.current = 0; pending.current = 0; serverMins.current = 0; cont.current = 0 }
      const active = document.visibilityState === 'visible' && now - lastInput.current < IDLE_MS
      if (active) {
        secs.current += TICK_S; pending.current += TICK_S; cont.current += TICK_S; lastActive.current = now
      } else if (now - lastActive.current > IDLE_MS) {
        cont.current = 0 // natural break
      }
      write(`hs_st_${uid}_${day.current}`, { secs: secs.current, pending: pending.current })
      const mins = Math.max(Math.round(secs.current / 60), serverMins.current)
      setTodayMins(mins)
      setContinuousMins(Math.floor(cont.current / 60))
      if (pending.current >= 180) sync()
    }, TICK_S * 1000)
    return () => clearInterval(t)
  }, [uid, isStudent, consent, sync])

  // screen-edge glow rules
  useEffect(() => {
    if (!isStudent || !settings.glowEnabled || Date.now() < snoozeUntil.current) return
    if (glow?.reason === 'timer') return
    if (todayMins >= settings.dailyLimitHours * 60) {
      setGlow({ reason: 'daily', message: `You've passed ${settings.dailyLimitHours}h of screen time today. Drink some water and rest your eyes for a few minutes.` })
    } else if (continuousMins >= settings.breakEveryMins) {
      setGlow({ reason: 'continuous', message: `${continuousMins} minutes without a break. Look 20 ft away for 20 seconds and take a sip of water.` })
    }
  }, [todayMins, continuousMins, settings, isStudent, glow?.reason])

  // hydration + evening check-in reminders (while the site is open)
  useEffect(() => {
    if (!uid || !isStudent) return
    const startedAt = Date.now()
    const t = setInterval(() => {
      const now = Date.now(), day = localDate()
      if (settings.waterEveryMins > 0) {
        const last = Number(read(`hs_last_water_${uid}`, 0)) || startedAt
        if (now - last >= settings.waterEveryMins * 60000) {
          write(`hs_last_water_${uid}`, now)
          notify('Water break', 'A few sips now helps keep headaches away.')
          setGlow({ reason: 'timer', message: 'Hydration reminder: drink a glass of water now. Use the +250 ml button on Today to log it.' })
        }
      }
      if (settings.checkinReminder && new Date().getHours() >= 21 && !read(`hs_logged_${uid}_${day}`, false) && !read(`hs_nudged_${uid}_${day}`, false)) {
        write(`hs_nudged_${uid}_${day}`, true)
        notify('HeadStart check-in', 'You haven’t logged today. It takes 30 seconds.')
        setGlow({ reason: 'timer', message: 'You haven’t done today’s check-in yet. It takes about 30 seconds and keeps your risk score accurate.' })
      }
    }, 30000)
    return () => clearInterval(t)
  }, [uid, isStudent, settings.waterEveryMins, settings.checkinReminder])

  // escalating limit alerts + limit lock
  const limitMins = settings.dailyLimitHours * 60
  const usedMins = Math.max(todayMins, manualMins)
  const quietOnce = useRef(false)
  useEffect(() => { quietOnce.current = true }, [manualMins])
  const saveLock = (n) => { setLockState(n); write(`hs_lock_${uid}`, n) }
  useEffect(() => {
    if (!uid || !isStudent || consent !== 'granted') return
    const day = localDate()
    const fired = read(`hs_alerts_${uid}_${day}`, {})
    const fire = (key, title, body, tone = 'info') => {
      if (fired[key]) return
      fired[key] = true; write(`hs_alerts_${uid}_${day}`, fired)
      notify(title, body); toast?.[tone === 'error' ? 'error' : 'info'](`${title}. ${body}`)
    }
    const left = limitMins - usedMins
    // A jump caused by entering phone time (or the first reading of a session) is recorded silently.
    if (quietOnce.current && !lock.fresh) {
      quietOnce.current = false
      ;['warn', 'limit', ...Array.from({ length: Math.max(0, Math.floor(-left / 30)) }, (_, i) => `over${i + 1}`)].forEach((k) => { if (left <= (k === 'warn' ? 45 : 0)) fired[k] = true })
      write(`hs_alerts_${uid}_${day}`, fired)
      return
    }
    if (lock.fresh && usedMins > 0) {
      quietOnce.current = false;
      // Session opened already near/over the limit: record past stages silently, show one clear message.
      ['warn', 'limit', ...Array.from({ length: Math.max(0, Math.floor(-left / 30)) }, (_, i) => `over${i + 1}`)].forEach((k) => { if (left <= (k === 'warn' ? 45 : 0)) fired[k] = true })
      write(`hs_alerts_${uid}_${day}`, fired)
      saveLock({ ...lock, fresh: false })
      if (left <= 0) toast?.info(settings.lockOnLimit
        ? `You’re ${fmtMins(-left)} over today’s ${settings.dailyLimitHours}h screen limit. HeadStart will lock in 10 minutes. Change this in Focus.`
        : `You’re ${fmtMins(-left)} over today’s ${settings.dailyLimitHours}h screen limit.`)
      return
    }
    if (settings.limitAlerts) {
      if (left <= 45 && left > 0) fire('warn', `${left} min of screen budget left`, 'Plan a break and finish the most important task first.')
      if (left <= 0) fire('limit', `You've reached your ${settings.dailyLimitHours}h screen limit`, settings.lockOnLimit ? 'HeadStart will lock so you can take a proper break.' : 'Rest your eyes and drink some water.', 'error')
      if (left <= -30) fire(`over${Math.floor(-left / 30)}`, `${Math.round(-left)} min over your screen limit`, 'Long screen sessions are a top migraine trigger for you.', 'error')
    }
  }, [usedMins, limitMins, uid, isStudent, consent, settings.limitAlerts, settings.lockOnLimit]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isStudent || consent !== 'granted' || !settings.lockOnLimit) { setLocked(false); return }
    const check = () => setLocked(usedMins >= limitMins && Date.now() > lock.graceUntil)
    check()
    const t = setInterval(check, 5000)
    return () => clearInterval(t)
  }, [usedMins, limitMins, lock.graceUntil, isStudent, consent, settings.lockOnLimit])

  const startLockBreak = (mins = 15) => saveLock({ ...lock, breakEndsAt: Date.now() + mins * 60000 })
  const finishLockBreak = () => { saveLock({ ...lock, breakEndsAt: 0, graceUntil: Date.now() + 30 * 60000 }); cont.current = 0; setContinuousMins(0) }
  const overrideLock = (mins = 15) => saveLock({ ...lock, graceUntil: Date.now() + mins * 60000, overrides: (lock.overrides || 0) + 1 })

  // in-app dimming: manual level, plus auto-dim as the budget runs out and after 9 PM
  const pct = limitMins ? usedMins / limitMins : 0
  const autoLevel = settings.autoDim && isStudent && consent === 'granted'
    ? Math.min(20, Math.max(0, (pct - 0.5) / 0.5) * 20) + (new Date().getHours() >= 21 ? 10 : 0)
    : 0
  const dimLevel = Math.min(70, Math.max(settings.dimLevel || 0, autoLevel))

  const requestNotifications = async () => {
    try { if ('Notification' in window) return await Notification.requestPermission() } catch { /* unsupported */ }
    return 'unsupported'
  }
  const markLogged = (day) => write(`hs_logged_${uid}_${day}`, true)

  const dismissGlow = (snoozeMins = 20) => { snoozeUntil.current = Date.now() + snoozeMins * 60000; setGlow(null) }
  const takeBreak = () => { cont.current = 0; setContinuousMins(0); dismissGlow(20) }
  const triggerGlow = (message) => setGlow({ reason: 'timer', message })

  const value = {
    enabled: isStudent, consent, setConsent, settings, setSettings,
    todayMins, continuousMins, glow, dismissGlow, takeBreak, triggerGlow, lastSync, syncNow: sync, requestNotifications, markLogged,
    locked, lock, startLockBreak, finishLockBreak, overrideLock, dimLevel, autoLevel, limitMins, usedMins, manualMins, setManualMins,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useScreenTime = () => useContext(Ctx)
