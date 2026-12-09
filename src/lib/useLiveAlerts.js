import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { useRealtime } from './useRealtime'

/** Live alerts the current user may see (RLS-filtered), kept fresh via Supabase Realtime. */
export function useLiveAlerts(onNew) {
  const [alerts, setAlerts] = useState({})
  const load = useCallback(async () => {
    const { data } = await supabase.from('live_alerts').select('*')
    setAlerts(Object.fromEntries((data || []).map((a) => [a.student_id, a])))
  }, [])
  useEffect(() => { load() }, [load])
  useRealtime('live_alerts', (p) => {
    load()
    if (p.new?.is_active && (p.eventType === 'INSERT' || p.old?.status_type !== p.new?.status_type || !p.old?.is_active)) onNew?.(p.new)
  })
  const acknowledge = async (alertId) => {
    const { error } = await supabase.rpc('acknowledge_alert', { p_alert: alertId })
    if (!error) load()
    return error
  }
  return { alerts, reload: load, acknowledge }
}
