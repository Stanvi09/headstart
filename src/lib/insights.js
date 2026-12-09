import { effectiveScreenHours } from './risk'

/**
 * AI Pattern Insight: feature extraction + trigger weighting.
 *
 * FEATURES defines the model's input vector, so the same encoding can be fed to a trained
 * Random Forest / Logistic Regression later. `predictTriggerWeights` uses a transparent
 * heuristic (pain lift) by default; pass a `model` with `predict(vectors, labels)` to swap
 * in an ML model without touching the UI.
 */
export const FEATURES = [
  { key: 'short_sleep', label: 'Short sleep (<6h)', test: (l) => l.sleep_hours != null && l.sleep_hours < 6 },
  { key: 'high_screen', label: 'Screen time >4h', test: (l) => effectiveScreenHours(l) > 4 },
  { key: 'skipped_meals', label: 'Skipped meals', test: (l) => !!l.skipped_meals },
  { key: 'high_caffeine', label: 'Caffeine >3 cups', test: (l) => (l.caffeine_cups || 0) > 3 },
  { key: 'low_hydration', label: 'Water <1.5L', test: (l) => l.hydration_liters != null && l.hydration_liters < 1.5 },
]

export const toFeatureVector = (log) => FEATURES.map((f) => (f.test(log) ? 1 : 0))
export const toLabel = (log) => ((log.pain_level || 0) >= 5 ? 1 : 0) // "headache day"

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)

export function heuristicTriggerWeights(logs) {
  const usable = logs.filter((l) => l.sleep_hours != null)
  const rows = FEATURES.map((f) => {
    const withF = usable.filter(f.test).map((l) => l.pain_level || 0)
    const without = usable.filter((l) => !f.test(l)).map((l) => l.pain_level || 0)
    const mw = mean(withF), mo = mean(without)
    const lift = mw != null && mo != null ? mw - mo : 0
    return { ...f, test: undefined, daysWith: withF.length, avgPainWith: mw, avgPainWithout: mo, lift }
  })
  const maxLift = Math.max(0.0001, ...rows.map((r) => Math.max(0, r.lift)))
  return rows
    .map((r) => ({ ...r, weight: Math.max(0, r.lift) / maxLift }))
    .sort((a, b) => b.weight - a.weight)
}

export async function predictTriggerWeights(logs, { model } = {}) {
  if (model?.predict) {
    const usable = logs.filter((l) => l.sleep_hours != null)
    return model.predict(usable.map(toFeatureVector), usable.map(toLabel), FEATURES)
  }
  const weights = heuristicTriggerWeights(logs)
  const n = logs.filter((l) => l.sleep_hours != null).length
  return {
    model: 'Heuristic pain-lift v1',
    sampleSize: n,
    confidence: n >= 12 ? 'good' : n >= 7 ? 'fair' : 'low',
    weights,
  }
}
