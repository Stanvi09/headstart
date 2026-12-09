import { Siren, Phone } from 'lucide-react'
import { Card } from '../ui'
import { RED_FLAGS, EMERGENCY } from '../../data/campus'

export default function RedFlags({ compact }) {
  return (
    <Card title="When it's not just a migraine" icon={Siren} tone="danger" subtitle="Get urgent medical help if you notice any of these.">
      <ul className="space-y-2 text-sm">
        {(compact ? RED_FLAGS.slice(0, 4) : RED_FLAGS).map((f) => (
          <li key={f} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />{f}</li>
        ))}
      </ul>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {Object.values(EMERGENCY).map((e) => (
          <a key={e.label} href={`tel:${e.phone.replace(/\s/g, '')}`}
            className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm hover:border-danger/60">
            <Phone size={14} className="text-danger" />
            <span className="min-w-0"><span className="block truncate text-xs text-muted">{e.label}</span><b>{e.phone}</b></span>
          </a>
        ))}
      </div>
    </Card>
  )
}
