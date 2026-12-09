import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, isConfigured } from '../lib/supabaseClient'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/demo'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [ready, setReady] = useState(false)

  const loadProfile = useCallback(async (user) => {
    if (!user) { setProfile(null); return null }
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    setProfile(data || null)
    return data
  }, [])

  useEffect(() => {
    if (!isConfigured) { setReady(true); return }
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await loadProfile(data.session?.user)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/reset-password') {
        window.location.replace('/reset-password'); return
      }
      if (event === 'TOKEN_REFRESHED') return
      // defer Supabase calls out of the auth callback to avoid lock contention
      setTimeout(async () => { await loadProfile(s?.user); setReady(true) }, 0)
    })
    return () => { active = false; sub.subscription.unsubscribe() }
  }, [loadProfile])

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }

  /** Demo role-switcher: swaps the session to the seeded account for that role (RLS stays enforced). */
  const switchToDemoRole = async (role) => {
    const email = DEMO_ACCOUNTS[role]
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD })
    if (error) throw error
    setSession(data.session)
    return loadProfile(data.user)
  }

  const value = {
    session, user: session?.user ?? null, profile, ready,
    refreshProfile: () => loadProfile(session?.user), setProfile, signOut, switchToDemoRole, loadProfile,
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
