import { useEffect, useState } from 'react'
import { ShieldCheck, Save } from 'lucide-react'
import { Card, Button, Toggle, cx } from '../ui'
import { PERMISSIONS, roleInfo } from '../../lib/roles'
import * as api from '../../lib/api'
import { useToast } from '../../context/ToastContext'

const PRESETS = {
  minimal: { doctor: { habit_logs: false, diary: false, live_alerts: false }, professor: {}, parent: { case_alerts: true, live_alerts: false, weekly_digest: false } },
  recommended: api.DEFAULT_PRIVACY,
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
    try {
      const data = await api.updateProfile(profile.id, { privacy_settings: ps })
      toast.success('Privacy settings saved. Changes apply instantly.')
      onSaved(data)
    } catch (e) { toast.error(api.friendly(e)) } finally { setBusy(false) }
  }

  return (
    <Card title="Role-based privacy controls" icon={ShieldCheck} tone="ok"
      subtitle="Extras each role can see. Doctors always get the reports you send them; professors only ever get certificates."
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
                  <p className={cx('text-xs', n ? 'text-ok' : 'text-muted')}>{n ? `${n} in your circle` : 'No one added'}</p>
                </div>
              </div>
              <div className="space-y-3">
                {!perms.length && <p className="text-sm text-muted">Only the medical certificates for their own courses, after your doctor confirms an episode. Nothing else.</p>}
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
