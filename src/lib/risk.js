/**
 * Weighted Migraine Risk Engine (0–100).
 * Mirrors public.base_risk() + compute_habit_risk() in the SQL script; the server value is authoritative.
 */
export const HIGH_RISK_DAY = 50
export const PASS_RISK = 75
export const PASS_PAIN = 6
export const SCREEN_LIMIT_HOURS = 4

export const effectiveScreenHours = (log = {}) =>
  Math.max(Number(log.screen_time_hours) || 0, (Number(log.auto_tracked_screen_mins) || 0) / 60)

export function riskFactors(log = {}) {
  const sleep = log.sleep_hours
  const screen = effectiveScreenHours(log)
  return [
    { key: 'sleep', label: 'Sleep under 5h', points: 30, active: sleep != null && sleep !== '' && Number(sleep) < 5 },
    { key: 'screen', label: 'Screen time over 4h', points: 25, active: screen > SCREEN_LIMIT_HOURS },
    { key: 'meals', label: 'Skipped meals', points: 20, active: !!log.skipped_meals },
    { key: 'fluids', label: 'Caffeine over 3 cups or water under 1.5L', points: 15,
      active: (Number(log.caffeine_cups) || 0) > 3 || (log.hydration_liters != null && log.hydration_liters !== '' && Number(log.hydration_liters) < 1.5) },
  ]
}

export const baseRisk = (log) => riskFactors(log).reduce((s, f) => s + (f.active ? f.points : 0), 0)

/** previousTwo: logs for the two calendar days before `log` (any order). */
export function computeRisk(log, previousTwo = []) {
  const factors = riskFactors(log)
  const base = factors.reduce((s, f) => s + (f.active ? f.points : 0), 0)
  const streak = base >= HIGH_RISK_DAY && previousTwo.length === 2 && previousTwo.every((l) => baseRisk(l) >= HIGH_RISK_DAY)
  factors.push({ key: 'streak', label: '3-day high-risk streak', points: 10, active: streak })
  return { score: Math.min(100, base + (streak ? 10 : 0)), factors }
}

export const riskLevel = (score) =>
  score >= PASS_RISK ? { label: 'High', tone: 'danger' }
    : score >= 40 ? { label: 'Moderate', tone: 'warn' }
    : { label: 'Low', tone: 'ok' }

export const TIPS = {
  sleep: {
    title: 'Protect tonight’s sleep',
    tips: ['Aim for 7–8h. Even a 20-min nap before 4 PM helps.', 'Screens off 45 min before bed; set phone to grayscale.', 'Keep wake-up time steady, even after a late night.'],
  },
  screen: {
    title: 'Give your eyes a break',
    tips: ['Use the 20-20-20 rule: every 20 min, look 20 ft away for 20 s.', 'Turn on Amber mode and drop brightness to match the room.', 'Switch to printed notes or audio lectures for the next hour.'],
  },
  meals: {
    title: 'Don’t skip the next meal',
    tips: ['Eat something with protein within the hour.', 'Keep nuts, fruit or biscuits in your bag for lab days.', 'Ask a roommate or the mess to save a plate if you’re running late.'],
  },
  fluids: {
    title: 'Rebalance fluids',
    tips: ['Drink a full glass of water now, then a bottle before evening.', 'Cap coffee/tea at 2–3 cups and none after 4 PM.', 'Add ORS or a pinch of salt + sugar if you’ve been sweating.'],
  },
  streak: {
    title: 'Break the streak',
    tips: ['Three heavy days in a row: plan a lighter evening today.', 'Request a Health Pass if a deadline is making things worse.', 'Talk to the campus nurse if this keeps repeating.'],
  },
  none: {
    title: 'You’re in a good place',
    tips: ['Keep your routine steady and log daily.', 'Small, regular meals and water through the day.', 'Use the study timer to pace screen-heavy work.'],
  },
}

export function topTip(factors) {
  const active = factors.filter((f) => f.active).sort((a, b) => b.points - a.points)
  return { key: active[0]?.key || 'none', ...TIPS[active[0]?.key || 'none'] }
}
