import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { localDate } from '../lib/date'
import { useAuth } from './AuthContext'

/**
 * Auto screen-time tracking (Page Visibility API + activity/idle detection).
 * Counts time while this tab is visible AND the user interacted in the last 5 minutes,
 * then syncs whole minutes to Supabase via the add_screen_minutes() RPC.
 */
const Ctx = createContext(null)
const TICK_S = 15
const IDLE_MS = 5 * 60 * 1000
const DEFAULT_SETTINGS = { dailyLimitHours: 4, breakEveryMins: 45, glowEnabled: true }

const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v) } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

export function ScreenTimeProvider({ children }) {
  const { user, profile } = useAuth()
  const uid = user?.id
  const isStudent = profile?.role === 'student'

  const [consent, setConsentState] = useState(null) // 'granted' | 'declined' | null
  const [settings, setSettingsState] = useState(DEFAULT_SETTINGS)
  const [todayMins, setTodayMins] = useState(0)
  const [continuousMins, setContinuousMins] = useState(0)
  const [glow, setGlow] = useState(null) // { reason, message }
  const [lastSync, setLastSync] = useState(null)

  const secs = useRef(0), pending = useRef(0), cont = useRef(0)
  const lastInput = useRef(Date.now()), lastActive = useRef(Date.now())
  const snoozeUntil = useRef(0), serverMins = useRef(0), day = useRef(localDate())

  // load per-user state
  useEffect(() => {
    if (!uid || !isStudent) return
    setConsentState(read(`hs_consent_${uid}`, null))
    setSettingsState({ ...DEFAULT_SETTINGS, ...read(`hs_st_settings_${uid}`, {}) })
    day.current = localDate()
    const saved = read(`hs_st_${uid}_${day.current}`, { secs: 0, pending: 0 })
    secs.current = saved.secs; pending.current = saved.pending
    setTodayMins(Math.round(saved.secs / 60))
    supabase.from('habit_logs').select('auto_tracked_screen_mins').eq('student_id', uid).eq('log_date', day.current).maybeSingle()
      .then(({ data }) => {
        serverMins.current = data?.auto_tracked_screen_mins || 0
        setTodayMins((m) => Math.max(m, serverMins.current))
      })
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

  const sync = useCallback(async () => {
    if (!uid || pending.current < 60) return
    const delta = Math.min(30, Math.floor(pending.current / 60))
    const { data, error } = await supabase.rpc('add_screen_minutes', { p_delta: delta, p_date: day.current })
    if (!error) {
      pending.current -= delta * 60
      serverMins.current = data
      setLastSync(new Date())
      setTodayMins(Math.max(Math.round(secs.current / 60), data))
      write(`hs_st_${uid}_${day.current}`, { secs: secs.current, pending: pending.current })
    }
  }, [uid])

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
      if (pending.current >= 60) sync()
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

  const dismissGlow = (snoozeMins = 20) => { snoozeUntil.current = Date.now() + snoozeMins * 60000; setGlow(null) }
  const takeBreak = () => { cont.current = 0; setContinuousMins(0); dismissGlow(20) }
  const triggerGlow = (message) => setGlow({ reason: 'timer', message })

  const value = {
    enabled: isStudent, consent, setConsent, settings, setSettings,
    todayMins, continuousMins, glow, dismissGlow, takeBreak, triggerGlow, lastSync, syncNow: sync,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useScreenTime = () => useContext(Ctx)
