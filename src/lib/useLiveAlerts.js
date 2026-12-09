import { useEffect, useRef, useState } from 'react'
import * as api from './api'
import { useAuth } from '../context/AuthContext'

/** Live alerts shared with me, updated in real time. */
export function useLiveAlerts(onNew) {
  const { profile } = useAuth()
  const [alerts, setAlerts] = useState({})
  const prev = useRef(null)
  const cb = useRef(onNew); cb.current = onNew
  useEffect(() => api.watchAlertsForMe(profile.id, (map) => {
    if (prev.current) {
      for (const a of Object.values(map)) {
        const old = prev.current[a.student_id]
        if (a.is_active && (!old || !old.is_active || old.status_type !== a.status_type)) cb.current?.(a)
      }
    }
    prev.current = map
    setAlerts(map)
  }), [profile.id])
  const acknowledge = async (studentId) => {
    try { await api.acknowledgeAlert(studentId, profile); return null } catch (e) { return e }
  }
  return { alerts, acknowledge }
}
