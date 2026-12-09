import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { cx } from '../components/ui'

const ToastCtx = createContext(null)
let id = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const dismiss = useCallback((tid) => setToasts((t) => t.filter((x) => x.id !== tid)), [])
  const push = useCallback((message, tone = 'ok', ms = 4200) => {
    const tid = ++id
    setToasts((t) => [...t.slice(-1), { id: tid, message, tone }])
    setTimeout(() => dismiss(tid), ms)
  }, [dismiss])
  const toast = useMemo(() => ({ success: (m) => push(m, 'ok'), error: (m) => push(m, 'danger', 6000), info: (m) => push(m, 'info') }), [push])
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed inset-x-4 bottom-24 z-[90] flex flex-col gap-2 sm:inset-x-auto sm:right-5 sm:w-[360px] lg:bottom-5" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.tone === 'ok' ? CheckCircle2 : t.tone === 'danger' ? AlertTriangle : Info
          return (
            <div key={t.id} className="fade-up flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm shadow-lg">
              <Icon size={18} className={cx('mt-0.5 shrink-0', t.tone === 'ok' ? 'text-ok' : t.tone === 'danger' ? 'text-danger' : 'text-info')} />
              <span className="flex-1 text-ink">{t.message}</span>
              <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-muted hover:text-ink cursor-pointer"><X size={15} /></button>
            </div>
          )
        })}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
