/**
 * AI severity assessment with a local Ollama model.
 *
 * The student's browser calls Ollama directly (default http://localhost:11434).
 * If Ollama is not running or returns something unusable, a transparent rule-based
 * estimate is used instead, so the flow never blocks. The doctor always has the final say.
 */
import { SYMPTOMS } from './alerts'

const env = import.meta.env
export const OLLAMA_URL = (env.VITE_OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, '')
export const OLLAMA_MODEL = env.VITE_OLLAMA_MODEL || 'llama3.2'
const TIMEOUT_MS = 90_000

export const SEVERITIES = ['mild', 'moderate', 'severe']
export const SEVERITY_INFO = {
  mild: { label: 'Mild', tone: 'ok', rest: 0, help: 'Check in with a message. Water, a snack and a quiet, dim space usually help.' },
  moderate: { label: 'Moderate', tone: 'warn', rest: 1, help: 'Call or visit if you can. Help them rest in a dark, quiet room, bring water and food, and make sure they have their own medicine.' },
  severe: { label: 'Severe', tone: 'danger', rest: 2, help: 'Reach them now. Stay with them or get someone nearby to. If they have weakness, confusion, fever with a stiff neck or the worst headache of their life, call emergency services.' },
}
export const severityInfo = (s) => SEVERITY_INFO[s] || SEVERITY_INFO.moderate

const SCHEMA = {
  type: 'object',
  properties: {
    severity: { type: 'string', enum: SEVERITIES },
    score: { type: 'integer', minimum: 1, maximum: 10 },
    summary: { type: 'string' },
    findings: { type: 'array', items: { type: 'string' } },
    rest_days: { type: 'integer', minimum: 0, maximum: 7 },
    advice: { type: 'string' },
  },
  required: ['severity', 'score', 'summary', 'findings', 'rest_days', 'advice'],
}

const symptomLabel = (k) => SYMPTOMS.find((s) => s.key === k)?.label || k

function describe(input) {
  const c = input.context || {}
  const lines = [
    `Pain now: ${input.pain_level}/10. Started: ${input.onset ? new Date(input.onset).toLocaleString() : 'unknown'}. Lasting about ${input.duration_hours ?? '?'} hours.`,
    `Symptoms: ${(input.symptoms || []).map(symptomLabel).join(', ') || 'none ticked'}.`,
    input.red_flags?.length ? `RED-FLAG signs reported: ${input.red_flags.join('; ')}.` : 'No red-flag signs reported.',
    `Pain points / what is hardest right now: ${input.pain_points || 'not given'}.`,
    input.notes ? `Extra notes: ${input.notes}` : null,
    `Last 7 days of logs: ${c.days_logged ?? 0} days logged, average sleep ${c.avg_sleep ?? '?'}h, average screen time ${c.avg_screen ?? '?'}h, ${c.headache_days ?? 0} headache days (${c.severe_days ?? 0} severe), painkillers on ${c.painkiller_days ?? 0} days, latest trigger-risk score ${c.latest_risk ?? '?'}%.`,
    `Academic schedule affected: ${(input.schedule || []).map((s) => `${s.type} "${s.title}" for ${s.course} due ${s.due}`).join('; ') || 'none listed'}.`,
  ]
  return lines.filter(Boolean).join('\n')
}

const SYSTEM = `You are a clinical triage assistant for a university health centre. A student with migraine has filed an episode report.
Estimate how severe this episode is and write a concise report for the reviewing doctor. You do not diagnose; the doctor confirms.
Rules:
- severity: "mild" (can attend with small adjustments), "moderate" (needs rest today, likely misses work), "severe" (disabling, needs 2+ days or urgent review).
- Any red-flag sign means severity "severe" and the advice must say to seek urgent care.
- score: 1-10 overall severity.
- summary: at most 70 words, clinical and neutral, third person ("The student reports...").
- findings: 2-4 short bullet facts that drove your estimate.
- rest_days: suggested days off academic work (0-7).
- advice: one sentence for the student.
Reply with JSON only.`

/** Transparent fallback used when Ollama is unavailable. */
export function ruleAssess(input) {
  const c = input.context || {}
  const sym = input.symptoms || []
  let score = Math.round((Number(input.pain_level) || 0) * 0.6)
  if (sym.includes('nausea')) score += 1
  if (sym.includes('aura')) score += 1
  if (sym.includes('light_sensitivity') && sym.includes('sound_sensitivity')) score += 1
  if ((input.duration_hours || 0) >= 24) score += 2
  else if ((input.duration_hours || 0) >= 8) score += 1
  if ((c.severe_days || 0) >= 2) score += 1
  if ((c.painkiller_days || 0) >= 4) score += 1
  score = Math.max(1, Math.min(10, score))
  const flags = input.red_flags?.length > 0
  if (flags) score = Math.max(score, 9)
  const severity = flags || score >= 7 ? 'severe' : score >= 4 ? 'moderate' : 'mild'
  const findings = [
    `Pain ${input.pain_level}/10 for about ${input.duration_hours ?? '?'}h`,
    sym.length ? `Symptoms: ${sym.map(symptomLabel).join(', ')}` : null,
    c.days_logged ? `Avg sleep ${c.avg_sleep}h, ${c.headache_days} headache days in the last week` : null,
    flags ? `Red-flag signs: ${input.red_flags.join('; ')}` : null,
  ].filter(Boolean)
  return {
    severity, score,
    summary: `The student reports a migraine episode with pain ${input.pain_level}/10 lasting about ${input.duration_hours ?? 'an unknown number of'} hours${sym.length ? `, with ${sym.map(symptomLabel).join(', ').toLowerCase()}` : ''}. ${input.pain_points ? `Main difficulty: ${String(input.pain_points).slice(0, 140).replace(/[.!\s]+$/, '')}.` : ''} Estimated ${severity} by the HeadStart rule engine; awaiting doctor review.`.replace(/\s+/g, ' ').trim(),
    findings,
    rest_days: severityInfo(severity).rest,
    advice: flags ? 'Some of your symptoms need urgent care: go to the health centre or call emergency services now.' : severity === 'mild' ? 'Rest your eyes, drink water and eat something; your doctor will review this.' : 'Rest in a dark, quiet room and take your own prescribed medicine; your doctor will review this.',
    source: 'rules', model: 'HeadStart rules',
  }
}

function clean(raw, input) {
  const sev = SEVERITIES.includes(raw?.severity) ? raw.severity : null
  if (!sev || typeof raw.summary !== 'string' || !raw.summary.trim()) throw new Error('Model reply was missing fields')
  const flags = input.red_flags?.length > 0
  const severity = flags ? 'severe' : sev
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d)
  return {
    severity,
    score: flags ? Math.max(9, int(raw.score, 1, 10, 9)) : int(raw.score, 1, 10, 5),
    summary: raw.summary.trim().slice(0, 700),
    findings: (Array.isArray(raw.findings) ? raw.findings : []).map(String).filter(Boolean).slice(0, 4),
    rest_days: int(raw.rest_days, 0, 7, severityInfo(severity).rest),
    advice: String(raw.advice || '').slice(0, 300) || (flags ? 'Seek urgent care now.' : 'Rest and wait for your doctor’s review.'),
    source: 'ollama', model: OLLAMA_MODEL,
  }
}

/** Is Ollama reachable, and is the configured model pulled? */
export async function ollamaStatus() {
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3000) })
    if (!r.ok) return { ok: false, reason: `Ollama answered ${r.status}` }
    const { models = [] } = await r.json()
    const has = models.some((m) => m.name === OLLAMA_MODEL || m.name === `${OLLAMA_MODEL}:latest` || m.model === OLLAMA_MODEL)
    return has ? { ok: true } : { ok: false, reason: `Model "${OLLAMA_MODEL}" is not pulled. Run: ollama pull ${OLLAMA_MODEL}` }
  } catch {
    return { ok: false, reason: `Can’t reach Ollama at ${OLLAMA_URL}` }
  }
}

/**
 * Returns { severity, score, summary, findings, rest_days, advice, source, model, fallback_reason? }.
 * Never throws: falls back to ruleAssess.
 */
export async function assessEpisode(input) {
  try {
    const r = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model: OLLAMA_MODEL, stream: false, format: SCHEMA,
        options: { temperature: 0.2 },
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: describe(input) }],
      }),
    })
    if (!r.ok) throw new Error(`Ollama answered ${r.status}${r.status === 404 ? ` (is "${OLLAMA_MODEL}" pulled?)` : ''}`)
    const data = await r.json()
    return clean(JSON.parse(data?.message?.content || '{}'), input)
  } catch (e) {
    const reason = e?.name === 'TimeoutError' ? 'Ollama took too long' : e instanceof TypeError ? `Can’t reach Ollama at ${OLLAMA_URL}` : e.message
    return { ...ruleAssess(input), fallback_reason: reason }
  }
}
