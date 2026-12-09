import { useEffect, useState } from 'react'
import { Inbox, CheckCircle2, Users, Clock } from 'lucide-react'
import { PageHeader, Stat, Card } from '../../components/ui'
import PassQueue, { VerifyCode } from '../../components/PassQueue'
import { useMyStudents } from '../../lib/useMyStudents'
import { useRealtime } from '../../lib/useRealtime'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../context/AuthContext'

export default function ProfessorDashboard() {
  const { profile } = useAuth()
  const { students, byId } = useMyStudents()
  const [stats, setStats] = useState({ pending: 0, approved: 0, active: 0 })
  const loadStats = async () => {
    const { data } = await supabase.from('health_passes').select('status, expires_at, approved_at').eq('target_role', 'professor')
    const now = new Date()
    setStats({
      pending: (data || []).filter((p) => p.status === 'pending').length,
      approved: (data || []).filter((p) => p.status === 'approved' && new Date(p.approved_at) > new Date(now - 7 * 864e5)).length,
      active: (data || []).filter((p) => p.status === 'approved' && new Date(p.expires_at) > now).length,
    })
  }
  useEffect(() => { loadStats() }, [])
  useRealtime('health_passes', loadStats)

  return (
    <div>
      <PageHeader eyebrow="Professor / Lecturer" title={`Welcome, ${profile.full_name}`}>
        Review verified Health Passes and grant 24-hour assignment or exam leeway in one click.
      </PageHeader>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pending requests" value={stats.pending} icon={Inbox} tone="warn" />
        <Stat label="Active extensions" value={stats.active} icon={Clock} tone="info" sub="Within their 24h window" />
        <Stat label="Approved this week" value={stats.approved} icon={CheckCircle2} tone="ok" />
        <Stat label="Students sharing with you" value={students.length} icon={Users} />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8"><PassQueue targetRole="professor" byId={byId} title="Verifiable Health Pass queue" /></div>
        <div className="space-y-5 lg:col-span-4">
          <VerifyCode />
          <Card title="Good practice" subtitle="Supporting students with migraines">
            <ul className="space-y-2 text-sm text-muted">
              <li>• Spread deadlines across the week. Clustered submissions drive sleep loss.</li>
              <li>• Share slides in advance and allow dark-mode or printed copies.</li>
              <li>• A 24h extension is usually enough; a migraine attack typically lasts 4–72 hours.</li>
              <li>• Don't ask for medical details. The pass is already verified.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
