import {
  GraduationCap, Presentation, FlaskConical, Stethoscope, Users, Building2, HeartHandshake, BrainCircuit,
} from 'lucide-react'

export const ROLES = [
  { value: 'student', label: 'Student', short: 'Student', icon: GraduationCap },
  { value: 'professor', label: 'Professor / Lecturer', short: 'Professor', icon: Presentation },
  { value: 'lab_assistant', label: 'Lab Assistant', short: 'Lab Assistant', icon: FlaskConical },
  { value: 'doctor', label: 'Doctor / Campus Nurse', short: 'Doctor', icon: Stethoscope },
  { value: 'roommate', label: 'Roommate / Peer Buddy', short: 'Roommate', icon: Users },
  { value: 'warden', label: 'Hostel Warden', short: 'Warden', icon: Building2 },
  { value: 'parent', label: 'Parent / Guardian', short: 'Parent', icon: HeartHandshake },
  { value: 'counselor', label: 'Campus Counselor / HOD', short: 'Counselor', icon: BrainCircuit },
]

export const roleInfo = (v) => ROLES.find((r) => r.value === v) || ROLES[0]
export const roleHome = (v) => `/dashboard/${v || 'student'}`

// What each care-team role can be granted (shown in the student's Privacy Controls)
export const PERMISSIONS = {
  professor: [{ key: 'health_passes', label: 'Verified Health Passes', hint: 'Badge + trigger summary only' }],
  lab_assistant: [
    { key: 'health_passes', label: 'Lab Health Passes', hint: 'Extra lab time / low-glare seat requests' },
    { key: 'live_alerts', label: 'Live status', hint: 'e.g. "Photophobia / Needs Quiet"' },
  ],
  doctor: [
    { key: 'habit_logs', label: '14-day habit logs', hint: 'Sleep, screens, meals, pain, medication' },
    { key: 'health_passes', label: 'Health Passes' },
    { key: 'live_alerts', label: 'Live status' },
    { key: 'diary', label: 'Private diary notes', hint: 'Off by default' },
  ],
  roommate: [{ key: 'live_alerts', label: 'Live status & action cues' }],
  warden: [
    { key: 'live_alerts', label: 'Live status' },
    { key: 'meal_flags', label: 'Meal & severe-pain flags', hint: 'No raw logs, only flags' },
  ],
  parent: [
    { key: 'weekly_digest', label: 'Weekly wellness digest', hint: 'Weekly averages, never hourly' },
    { key: 'live_alerts', label: 'Live status (severe episodes)' },
  ],
  counselor: [{ key: 'anonymous_aggregate', label: 'Include me in anonymous campus stats', hint: 'Groups of 3+ only' }],
}
