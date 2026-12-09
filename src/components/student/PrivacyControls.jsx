import { useEffect, useState } from 'react'
import { ShieldCheck, Save } from 'lucide-react'
import { Card, Button, Toggle, cx } from '../ui'
import { PERMISSIONS, roleInfo } from '../../lib/roles'
import { supabase } from '../../lib/supabaseClient'
import { useToast } from '../../context/ToastContext'

const PRESETS = {
  minimal: { professor: { health_passes: true }, lab_assistant: { health_passes: true, live_alerts: false }, doctor: { habit_logs: false, health_passes: false, live_alerts: false, diary: false },
    roommate: { live_alerts: true }, warden: { live_alerts: false, meal_flags: false }, parent: { weekly_digest: false, live_alerts: false }, counselor: { anonymous_aggregate: true } },
  recommended: { professor: { health_passes: true }, lab_assistant: { health_passes: true, live_alerts: true }, doctor: { habit_logs: true, health_passes: true, live_alerts: true, diary: false },
    roommate: { live_alerts: true }, warden: { live_alerts: true, meal_flags: true }, parent: { weekly_digest: true, live_alerts: true }, counselor: { anonymous_aggregate: true } },
}

export default function PrivacyControls({ profile, circle, onSaved }) {
  const toast = useToast()
  const [ps, setPs] = useState(profile.privacy_settings || {})
  const [busy, setBusy] = useState(false)
  useEffect(() => setPs(profile.privacy_settings || {}), [profile.privacy_settings])
  const dirty = JSON.stringify(ps) !== JSON.stringify(profile.privacy_settings)

  const set = (role, key, v) => setPs((p) => ({ ...p, [role]: { ...(p[role] || {}), [key]: v } }))
  const save = async () => {
    setBusy(true)
    const { data, error } = await supabase.from('profiles').update({ privacy_settings: ps }).eq('id', profile.id).select().single()
    setBusy(false)
    if (error) return toast.error(error.message)
    toast.success('Privacy settings saved. Changes apply instantly.')
    onSaved(data)
  }

  return (
    <Card title="Role-based privacy controls" icon={ShieldCheck} tone="ok"
      subtitle="Decide exactly what each role in your circle can see. Professors never see diaries or raw logs."
      action={
        <div className="flex gap-1">
          {Object.keys(PRESETS).map((k) => (
            <button key={k} onClick={() => setPs(PRESETS[k])} className="rounded-lg border border-line px-2.5 py-1 text-xs font-semibold capitalize text-muted hover:text-ink cursor-pointer">{k}</button>
          ))}
        </div>
      }>
      <div className="divide-y divide-line rounded-xl border border-line">
        {Object.entries(PERMISSIONS).map(([role, perms]) => {
          const r = roleInfo(role)
          const n = circle.filter((m) => m.role === role).length
          return (
            <div key={role} className="grid gap-3 p-4 md:grid-cols-[200px_1fr]">
              <div className="flex items-start gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface-2 text-muted"><r.icon size={16} /></span>
                <div>
                  <p className="text-sm font-semibold">{r.label}</p>
                  <p className={cx('text-xs', n ? 'text-ok' : 'text-muted')}>{role === 'counselor' ? 'Anonymous only' : n ? `${n} in your circle` : 'No one added'}</p>
                </div>
              </div>
              <div className="space-y-3">
                {perms.map((p) => (
                  <Toggle key={p.key} checked={!!ps?.[role]?.[p.key]} onChange={(v) => set(role, p.key, v)} label={p.label} description={p.hint} />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        {dirty && <span className="text-xs font-semibold text-warn">Unsaved changes</span>}
        <Button icon={Save} onClick={save} loading={busy} disabled={!dirty}>Save privacy settings</Button>
      </div>
    </Card>
  )
}
