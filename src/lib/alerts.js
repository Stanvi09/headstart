import { EyeOff, Flame, Droplets, UtensilsCrossed, Pill, BedDouble, Volume2 } from 'lucide-react'

// One-click status broadcast types + the action cue care-team members see
export const STATUS_TYPES = [
  { type: 'Photophobia / Needs Quiet', icon: EyeOff, tone: 'warn',
    cue: 'Dim or switch off lights, close curtains, keep noise down.', lab: 'Lower monitor brightness, offer a seat away from windows.' },
  { type: 'Severe Pain', icon: Flame, tone: 'danger',
    cue: 'Check in with them now. If any red-flag sign appears, call campus emergency.', lab: 'Allow them to step out; inform the faculty in charge.' },
  { type: 'Needs Water', icon: Droplets, tone: 'info',
    cue: 'Bring a glass or bottle of water.', lab: 'Allow a water break.' },
  { type: 'Needs Food', icon: UtensilsCrossed, tone: 'ok',
    cue: 'Bring something light to eat (fruit, toast, biscuits).', lab: 'Allow a short snack break.' },
  { type: 'Needs Medicine', icon: Pill, tone: 'warn',
    cue: 'Help them reach THEIR prescribed medicine. Never share your own.', lab: 'Allow them to fetch their medication.' },
  { type: 'Resting · Do Not Disturb', icon: BedDouble, tone: 'info',
    cue: 'Keep the room dark and quiet; avoid calls or knocking.', lab: 'Excuse from the current session.' },
  { type: 'Sound Sensitivity', icon: Volume2, tone: 'warn',
    cue: 'Lower music/TV, use headphones, speak softly.', lab: 'Seat them away from machines and fans.' },
]

export const statusInfo = (type) => STATUS_TYPES.find((s) => s.type === type) || { type, icon: EyeOff, tone: 'warn', cue: '', lab: '' }

export const SYMPTOMS = [
  { key: 'light_sensitivity', label: 'Light sensitivity' },
  { key: 'sound_sensitivity', label: 'Sound sensitivity' },
  { key: 'nausea', label: 'Nausea' },
  { key: 'aura', label: 'Visual aura' },
  { key: 'neck_pain', label: 'Neck / shoulder pain' },
  { key: 'dizziness', label: 'Dizziness' },
]
