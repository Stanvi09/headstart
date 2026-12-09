// Clinical summary helpers shared by the Doctor portal and the PDF export.
export function summarize(logs) {
  const L = logs.filter((l) => l.sleep_hours != null)
  const n = L.length || 1
  const avg = (k) => L.reduce((s, l) => s + Number(l[k] || 0), 0) / n
  const medDays = L.filter((l) => l.painkiller_count > 0).length
  const headacheDays = L.filter((l) => l.pain_level >= 4)
  const auraDays = headacheDays.filter((l) => (l.symptoms || []).includes('aura')).length
  return {
    days: L.length,
    avgSleep: avg('sleep_hours'), avgPain: avg('pain_level'), avgWater: avg('hydration_liters'),
    headacheDays: headacheDays.length, severeDays: L.filter((l) => l.pain_level >= 7).length,
    medDays, totalDoses: L.reduce((s, l) => s + (l.painkiller_count || 0), 0),
    projectedMedDaysMonth: L.length ? Math.round((medDays / L.length) * 30) : 0,
    skippedDays: L.filter((l) => l.skipped_meals).length,
    shortSleepDays: L.filter((l) => l.sleep_hours < 5).length,
    auraDays,
    symptomCounts: L.flatMap((l) => l.symptoms || []).reduce((m, s) => ({ ...m, [s]: (m[s] || 0) + 1 }), {}),
  }
}

/**
 * Medication-overuse headache screen (ICHD-3 thresholds: ≥10 days/month for triptans/combination
 * analgesics, ≥15 days/month for simple analgesics). Projected from the 14-day window.
 */
export function overuseLevel(s) {
  if (s.projectedMedDaysMonth >= 15) return { tone: 'danger', label: 'High rebound-headache risk', text: `Painkillers on ${s.medDays} of ${s.days} days (≈${s.projectedMedDaysMonth} days/month), above the 15-day threshold for simple analgesics.` }
  if (s.projectedMedDaysMonth >= 10) return { tone: 'warn', label: 'Possible medication overuse', text: `Painkillers on ${s.medDays} of ${s.days} days (≈${s.projectedMedDaysMonth} days/month), at or above the 10-day threshold for triptans/combination analgesics.` }
  return { tone: 'ok', label: 'Within safe range', text: `Painkillers on ${s.medDays} of ${s.days} days (≈${s.projectedMedDaysMonth} days/month).` }
}
