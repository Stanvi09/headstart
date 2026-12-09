import { createContext, useContext, useEffect, useState } from 'react'

const ThemeCtx = createContext(null)

export function ThemeProvider({ children }) {
  const [amber, setAmber] = useState(() => {
    try { return localStorage.getItem('hs_theme') === 'amber' } catch { return false }
  })
  useEffect(() => {
    document.documentElement.classList.toggle('amber', amber)
    try { localStorage.setItem('hs_theme', amber ? 'amber' : 'light') } catch { /* storage unavailable */ }
  }, [amber])
  return <ThemeCtx.Provider value={{ amber, setAmber, toggle: () => setAmber((a) => !a) }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
