// Campus-specific directory. Edit this file to match your institution.

export const EMERGENCY = {
  campus: { label: 'Campus Health Centre', phone: '+91 80 0000 0000' },
  ambulance: { label: 'Ambulance', phone: '108' },
  national: { label: 'Emergency (India)', phone: '112' },
  mentalHealth: { label: 'Tele-MANAS (24×7 mental health)', phone: '14416' },
}

// hours: [openHH, closeHH] in 24h local time; days: 0 = Sunday
export const QUIET_ZONES = [
  { id: 'q1', type: 'quiet', name: 'Library Quiet Pod Room', building: 'Central Library, 2nd floor', hours: [8, 22], days: [1, 2, 3, 4, 5, 6],
    features: ['Dimmable lights', 'Recliners', 'No phones'], distance: '3 min from CSE block' },
  { id: 'q2', type: 'quiet', name: 'Wellness Rest Room', building: 'Student Activity Centre, G-04', hours: [9, 18], days: [1, 2, 3, 4, 5],
    features: ['Blackout curtains', 'Cot', 'Eye masks'], distance: '5 min from main gate' },
  { id: 'q3', type: 'quiet', name: 'Girls’ Hostel Sick Bay', building: 'Hostel B, Ground floor', hours: [0, 24], days: [0, 1, 2, 3, 4, 5, 6],
    features: ['24×7', 'Warden on call'], distance: 'Hostel B' },
  { id: 'q4', type: 'quiet', name: 'Boys’ Hostel Sick Bay', building: 'Hostel A, Ground floor', hours: [0, 24], days: [0, 1, 2, 3, 4, 5, 6],
    features: ['24×7', 'Warden on call'], distance: 'Hostel A' },
  { id: 'c1', type: 'clinic', name: 'Campus Health Centre', building: 'Near Gate 2', hours: [8, 20], days: [1, 2, 3, 4, 5, 6],
    features: ['Doctor 9–1 & 4–7', 'Nurse on duty', 'Dark observation room'], distance: '6 min from hostels' },
  { id: 'c2', type: 'clinic', name: 'Counselling & Wellness Cell', building: 'Admin Block, 1st floor', hours: [10, 17], days: [1, 2, 3, 4, 5],
    features: ['Walk-ins till 4 PM', 'Confidential'], distance: '4 min from library' },
  { id: 'h1', type: 'water', name: 'RO Water Point · CSE Block', building: 'Each floor, near lifts', hours: [7, 21], days: [1, 2, 3, 4, 5, 6],
    features: ['Chilled + room temp'], distance: 'CSE block' },
  { id: 'h2', type: 'water', name: 'Canteen Hydration Station', building: 'Main Canteen', hours: [7, 22], days: [0, 1, 2, 3, 4, 5, 6],
    features: ['ORS sachets at counter', 'Fruit'], distance: '2 min from library' },
  { id: 'h3', type: 'water', name: 'Lab Complex Water Cooler', building: 'Lab Complex, ground floor', hours: [8, 19], days: [1, 2, 3, 4, 5, 6],
    features: ['Outside Systems Lab 3'], distance: 'Lab complex' },
]

// Days to highlight on the counselor heatmap (relative to today, negative = past)
export const EXAM_WINDOW = { label: 'Mid-sem exams', fromDaysAgo: 6, toDaysAgo: 2 }

export const RED_FLAGS = [
  'Sudden, explosive “worst headache of my life” (thunderclap)',
  'Headache with fever, stiff neck or a rash',
  'New weakness, numbness, slurred speech or a drooping face',
  'Confusion, fainting, a seizure, or vision loss',
  'Headache after a head injury',
  'A new pattern of headaches that keeps getting worse',
]

export function isOpenNow(z, now = new Date()) {
  const h = now.getHours() + now.getMinutes() / 60
  return z.days.includes(now.getDay()) && h >= z.hours[0] && h < z.hours[1]
}

export const fmtHours = (z) =>
  z.hours[0] === 0 && z.hours[1] === 24 ? 'Open 24 hours'
    : `${fmt12(z.hours[0])} – ${fmt12(z.hours[1])}`

const fmt12 = (h) => `${((h + 11) % 12) + 1} ${h < 12 || h === 24 ? 'AM' : 'PM'}`
