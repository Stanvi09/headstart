import { useEffect, useRef } from 'react'
import { supabase } from './supabaseClient'

let n = 0
/** Subscribe to Postgres changes on a table (RLS-filtered by Supabase). */
export function useRealtime(table, onChange, { filter, enabled = true } = {}) {
  const cb = useRef(onChange)
  cb.current = onChange
  useEffect(() => {
    if (!enabled) return
    const channel = supabase
      .channel(`rt-${table}-${++n}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, (p) => cb.current?.(p))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [table, filter, enabled])
}
