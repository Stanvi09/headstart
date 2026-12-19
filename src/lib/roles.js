import { GraduationCap, Presentation, Stethoscope, HeartHandshake, Users } from 'lucide-react'

/** The five HeadStart portals. */
export const ROLES = [
  { value: 'student', label: 'Student (patient)', short: 'Student', icon: GraduationCap },
  { value: 'doctor', label: 'Doctor', short: 'Doctor', icon: Stethoscope },
  { value: 'professor', label: 'Professor', short: 'Professor', icon: Presentation },
  { value: 'parent', label: 'Parent / Guardian', short: 'Parent', icon: HeartHandshake },
  { value: 'friend', label: 'Friend', short: 'Friend', icon: Users },
]

export const ROLE_VALUES = ROLES.map((r) => r.value)
export const isKnownRole = (v) => ROLE_VALUES.includes(v)
export const roleInfo = (v) => ROLES.find((r) => r.value === v) || ROLES[0]
export const roleHome = (v) => `/dashboard/${isKnownRole(v) ? v : 'student'}`

// Optional extras each role can be granted (student's Privacy Controls).
// The core flow (report → doctor → certificate → professor, alert → parent & friend) always works.
export const PERMISSIONS = {
  doctor: [
    { key: 'habit_logs', label: 'Daily habit logs & trends', hint: 'Sleep, screens, meals, pain, medication' },
    { key: 'diary', label: 'Private diary notes', hint: 'Off by default' },
    { key: 'live_alerts', label: 'Live status' },
  ],
  professor: [],
  parent: [
    { key: 'case_alerts', label: 'Episode alerts', hint: 'Severity and how to help when you report an episode' },
    { key: 'live_alerts', label: 'Live status', hint: 'e.g. "Needs water", "Resting"' },
    { key: 'weekly_digest', label: 'Weekly wellness digest', hint: 'Weekly averages, never hourly' },
  ],
  friend: [
    { key: 'case_alerts', label: 'Episode alerts', hint: 'Severity and how to help when you report an episode' },
    { key: 'live_alerts', label: 'Live status', hint: 'e.g. "Needs water", "Resting"' },
  ],
}
export const SUPPORT_ROLES = ['parent', 'friend']
