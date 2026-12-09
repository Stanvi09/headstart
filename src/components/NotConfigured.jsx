import { Database } from 'lucide-react'
export default function NotConfigured() {
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        <Database className="mx-auto text-brand" size={32} />
        <h1 className="mt-4 font-display text-2xl font-semibold">Connect Supabase to start</h1>
        <p className="mt-2 text-muted">Add <code className="rounded bg-surface-2 px-1">VITE_SUPABASE_URL</code> and <code className="rounded bg-surface-2 px-1">VITE_SUPABASE_ANON_KEY</code> to the <code className="rounded bg-surface-2 px-1">.env</code> file, then restart <code className="rounded bg-surface-2 px-1">npm run dev</code>.</p>
      </div>
    </div>
  )
}
