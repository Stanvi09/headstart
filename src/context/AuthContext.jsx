import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { isConfigured } from '../lib/firebase'
import * as api from '../lib/api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/demo'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [ready, setReady] = useState(false)

  const loadProfile = useCallback(async (u) => {
    if (!u) { setProfile(null); return null }
    const p = await api.getProfile(u.uid).catch(() => null)
    setProfile(p)
    return p
  }, [])

  useEffect(() => {
    if (!isConfigured) { setReady(true); return }
    return api.onAuth(async (u) => {
      // Unverified real accounts are treated as signed out.
      const ok = u && (u.emailVerified || api.isDemoEmail(u.email))
      setUser(ok ? u : null)
      await loadProfile(ok ? u : null)
      setReady(true)
    })
  }, [loadProfile])

  const signOut = async () => { await api.signOut(); setProfile(null); setUser(null) }

  /** Demo role-switcher: swaps to the seeded account for that role (security rules stay enforced). */
  const switchToDemoRole = async (role) => {
    const u = await api.signIn(DEMO_ACCOUNTS[role], DEMO_PASSWORD)
    setUser(u)
    return loadProfile(u)
  }

  const value = {
    session: user ? { user } : null, user, profile, ready,
    refreshProfile: () => loadProfile(user), setProfile, signOut, switchToDemoRole, loadProfile,
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
