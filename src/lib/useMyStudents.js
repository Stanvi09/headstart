import { useCallback, useEffect, useState } from 'react'
import * as api from './api'
import { useAuth } from '../context/AuthContext'

/** Students who added the current user to their care circle, with the permissions they granted. */
export function useMyStudents() {
  const { profile } = useAuth()
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    const rows = await api.myStudents(profile).catch(() => [])
    setStudents(rows)
    setLoading(false)
  }, [profile])
  useEffect(() => { reload() }, [reload])
  const byId = Object.fromEntries(students.map((s) => [s.student_id, s]))
  return { students, byId, loading, reload }
}
