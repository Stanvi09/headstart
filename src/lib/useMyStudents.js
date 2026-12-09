import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

/** Students who added the current user to their care circle, with the permissions they granted. */
export function useMyStudents() {
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    const { data } = await supabase.rpc('my_students')
    setStudents(data || [])
    setLoading(false)
  }, [])
  useEffect(() => { reload() }, [reload])
  const byId = Object.fromEntries(students.map((s) => [s.student_id, s]))
  return { students, byId, loading, reload }
}
