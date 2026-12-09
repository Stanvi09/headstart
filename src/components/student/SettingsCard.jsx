import { useState } from 'react'
import { Settings2, Save } from 'lucide-react'
import { Card, Button, Field, Input, Slider, Toggle } from '../ui'
import { useScreenTime } from '../../context/ScreenTimeContext'
import { supabase } from '../../lib/supabaseClient'
import { useToast } from '../../context/ToastContext'

export default function SettingsCard({ profile, onSaved, part = 'all' }) {
  const st = useScreenTime()
  const toast = useToast()
  const [dept, setDept] = useState(profile.department_or_hostel || '')
  const [name, setName] = useState(profile.full_name || '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const { data, error } = await supabase.from('profiles').update({ department_or_hostel: dept.trim() || null, full_name: name.trim() }).eq('id', profile.id).select().single()
    setBusy(false)
    if (error) return toast.error(error.message)
    toast.success('Profile updated'); onSaved(data)
  }
  return (
    <Card title={part === 'screen' ? 'Screen-time settings' : part === 'profile' ? 'Your profile' : 'Profile & screen-time settings'} icon={Settings2}>
      <div className="space-y-4">
        {part !== 'screen' && <>
        <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Department · Hostel" hint="Format: 'CSE · Hostel A, Room 214'. The department feeds anonymous campus stats; the hostel helps your warden.">
          <Input value={dept} onChange={(e) => setDept(e.target.value)} placeholder="CSE · Hostel A, Room 214" />
        </Field>
        <Button icon={Save} onClick={save} loading={busy} variant="secondary">Save profile</Button>
        </>}
        {part !== 'profile' && <div className={part === 'screen' ? 'space-y-4' : 'space-y-4 border-t border-line pt-4'}>
          <Toggle checked={st.consent === 'granted'} onChange={(v) => st.setConsent(v ? 'granted' : 'declined')}
            label="Auto-track active screen time" description="Counts minutes while HeadStart is open and you're active" />
          <Toggle checked={st.settings.glowEnabled} onChange={(v) => st.setSettings({ glowEnabled: v })}
            label="Screen-edge glow reminders" description="Gentle amber border when you need a break" />
          <Slider label="Daily screen limit" value={st.settings.dailyLimitHours} onChange={(v) => st.setSettings({ dailyLimitHours: v })} min={2} max={10} step={0.5} unit=" h" />
          <Slider label="Break reminder every" value={st.settings.breakEveryMins} onChange={(v) => st.setSettings({ breakEveryMins: v })} min={20} max={120} step={5} unit=" min" />
        </div>}
      </div>
    </Card>
  )
}
