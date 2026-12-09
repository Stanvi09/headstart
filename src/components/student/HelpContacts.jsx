import { useEffect, useState } from 'react'
import { MessageCircle, UserPlus, Trash2, Phone, MapPin, Check, Send, Users } from 'lucide-react'
import { Card, Button, Input, Modal, Toggle, EmptyState, cx, toneClass } from '../ui'
import * as api from '../../lib/api'
import { useToast } from '../../context/ToastContext'

export const RELATIONS = ['Friend', 'Family', 'Doctor', 'Other']
const REL_TONE = { Friend: 'info', Family: 'brand', Doctor: 'ok', Other: 'neutral' }

/** Digits only, with India's +91 added to 10-digit numbers. */
export const waNumber = (raw = '') => {
  const d = raw.replace(/\D/g, '').replace(/^0+/, '')
  return d.length === 10 ? `91${d}` : d
}
const validNumber = (raw) => { const d = waNumber(raw); return d.length >= 11 && d.length <= 15 }

export function useContacts(uid) {
  const [contacts, setContacts] = useState(null)
  useEffect(() => { api.getContacts(uid).then(setContacts).catch(() => setContacts([])) }, [uid])
  const save = async (list) => { setContacts(list); await api.saveContacts(uid, list) }
  return { contacts: contacts || [], loaded: contacts !== null, save }
}

/** Manage friends, family and doctors who get WhatsApp alerts. They don't need a HeadStart account. */
export default function HelpContacts({ uid }) {
  const toast = useToast()
  const { contacts, save } = useContacts(uid)
  const [form, setForm] = useState({ name: '', phone: '', relation: 'Family' })
  const add = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error('Add a name.')
    if (!validNumber(form.phone)) return toast.error('Enter a WhatsApp number with country code, e.g. +91 98765 43210.')
    await save([...contacts, { id: crypto.randomUUID?.() || String(Date.now()), name: form.name.trim(), phone: form.phone.trim(), relation: form.relation, alerts: true }])
    setForm({ name: '', phone: '', relation: form.relation })
    toast.success(`${form.name.trim()} added. They’ll be offered in every WhatsApp alert.`)
  }
  const update = (id, patch) => save(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  const remove = (id) => save(contacts.filter((c) => c.id !== id))

  return (
    <Card title="WhatsApp help contacts" icon={MessageCircle} tone="ok"
      subtitle="Friends, family or your doctor. They get alerts on WhatsApp and don’t need a HeadStart account.">
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_1fr]">
        <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name, e.g. Amma" aria-label="Contact name" />
        <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="WhatsApp number" inputMode="tel" aria-label="WhatsApp number" />
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1 sm:col-span-1">
          {RELATIONS.map((r) => (
            <button type="button" key={r} onClick={() => setForm({ ...form, relation: r })} aria-pressed={form.relation === r}
              className={cx('flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-semibold cursor-pointer', form.relation === r ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>{r}</button>
          ))}
        </div>
        <Button type="submit" icon={UserPlus}>Add contact</Button>
      </form>
      <div className="mt-4 space-y-2">
        {!contacts.length && <EmptyState icon={Users} title="No help contacts yet">Add a parent, friend or your doctor. In an attack you can alert them in one tap each.</EmptyState>}
        {contacts.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2.5">
            <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold', toneClass(REL_TONE[c.relation]))}>{c.name[0]?.toUpperCase()}</span>
            <div className="min-w-[140px] flex-1">
              <p className="truncate text-sm font-semibold">{c.name} <span className="font-normal text-muted">· {c.relation}</span></p>
              <p className="flex items-center gap-1 truncate text-xs text-muted"><Phone size={11} /> +{waNumber(c.phone)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted">Alerts</span>
              <button type="button" role="switch" aria-checked={c.alerts} aria-label={`Include ${c.name} in alerts`} onClick={() => update(c.id, { alerts: !c.alerts })}
                className={cx('relative h-6 w-11 rounded-full transition cursor-pointer', c.alerts ? 'bg-ok' : 'bg-line')}>
                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all', c.alerts ? 'left-[22px]' : 'left-0.5')} />
              </button>
              <button onClick={() => remove(c.id)} aria-label={`Remove ${c.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger cursor-pointer"><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">WhatsApp doesn’t let websites send messages by themselves, so each alert opens WhatsApp with the message ready. You just tap Send.</p>
    </Card>
  )
}

/** Sheet that prepares a WhatsApp alert for each contact (one tap each) or for a group. */
export function WhatsAppAlert({ open, onClose, uid, name, status, detail }) {
  const { contacts, loaded } = useContacts(uid)
  const [withLoc, setWithLoc] = useState(false)
  const [loc, setLoc] = useState(null)
  const [locState, setLocState] = useState('')
  const [sent, setSent] = useState({})
  useEffect(() => { if (open) { setSent({}) } }, [open])
  useEffect(() => {
    if (!withLoc || loc) return
    if (!navigator.geolocation) { setLocState('Location is not available on this device.'); return }
    setLocState('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc(`https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`); setLocState('') },
      () => { setLocState('Location permission was denied.'); setWithLoc(false) },
      { enableHighAccuracy: true, timeout: 10000 })
  }, [withLoc, loc])

  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const text = [`🚨 HeadStart alert from ${name}`, `${status}${detail ? `: ${detail}` : ''}`, `Time: ${time}`,
    withLoc && loc ? `My location: ${loc}` : null, 'Please call or check on me.'].filter(Boolean).join('\n')
  const link = (num) => `https://wa.me/${num ? waNumber(num) : ''}?text=${encodeURIComponent(text)}`
  const list = contacts.filter((c) => c.alerts)

  return (
    <Modal open={open} onClose={onClose} title="Alert on WhatsApp">
      <div className="space-y-4">
        <pre className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3 font-sans text-sm">{text}</pre>
        <Toggle checked={withLoc} onChange={setWithLoc} label="Include my location" description={locState || 'Adds a Google Maps link to the message'} />
        {loaded && !list.length && <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">No help contacts yet. Add them in Care circle, or send to any chat below.</p>}
        <div className="space-y-2">
          {list.map((c) => (
            <a key={c.id} href={link(c.phone)} target="_blank" rel="noreferrer" onClick={() => setSent((s) => ({ ...s, [c.id]: true }))}
              className={cx('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition', sent[c.id] ? 'border-ok/50 bg-ok-soft' : 'border-line hover:bg-surface-2')}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#25D366] text-white">{sent[c.id] ? <Check size={17} /> : <MessageCircle size={17} />}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{c.name}</span><span className="block truncate text-xs text-muted">{c.relation} · +{waNumber(c.phone)}</span></span>
              <span className="shrink-0 text-sm font-bold text-ok">{sent[c.id] ? 'Opened' : 'Send'}</span>
            </a>
          ))}
        </div>
        <a href={link('')} target="_blank" rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-sm font-semibold text-muted hover:text-ink">
          <Send size={15} /> Send to a group or another chat
        </a>
        {withLoc && !loc && !locState.includes('denied') && <p className="flex items-center gap-1.5 text-xs text-muted"><MapPin size={12} /> {locState}</p>}
      </div>
    </Modal>
  )
}
