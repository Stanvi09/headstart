import { PageHeader } from '../components/ui'
import QuietZones from '../components/student/QuietZones'
import RedFlags from '../components/student/RedFlags'

export default function CampusHelp() {
  return (
    <div>
      <PageHeader eyebrow="Campus help" title="Quiet rooms, clinics & water">
        Dark, quiet places to rest, clinic hours and hydration points, plus the signs that mean it’s time to get urgent help.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8"><QuietZones /></div>
        <div className="xl:col-span-4"><RedFlags /></div>
      </div>
    </div>
  )
}
