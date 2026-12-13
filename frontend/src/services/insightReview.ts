/**
 * The doctor's decision on each AI prediction about the patient (age, sex, smoking, ...).
 *
 * Stored in this browser's localStorage, keyed by scan_id. The backend has no endpoint for it yet,
 * so this file is the ONLY place to change when one exists (keep the same three functions).
 *
 * A decision belongs to one specific analysis: it is stored together with a fingerprint of the
 * predictions, so after "Анализирај повторно" (new predictions) old decisions are NOT applied
 * to the new text.
 */
import type { PatientInsights } from './api'

export type Decision = 'approved' | 'denied'
/** prediction key -> decision. A missing key = the doctor has not decided yet. */
export type Decisions = Record<string, Decision>

const PREFIX = 'medcontour.insightReview.v1:'

/** Everything the doctor can approve or deny, in display order. */
export const predictionKeys = (d: PatientInsights): string[] => [
  'age',
  'sex',
  'smoking',
  'body_habitus',
  ...d.health_history.map((_, i) => `history:${i}`),
  ...(d.summary ? ['summary'] : []),
]

function fingerprint(d: PatientInsights): string {
  const text = JSON.stringify([d.age, d.sex, d.smoking, d.body_habitus, d.health_history, d.summary])
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return h.toString(36)
}

export function loadReview(scanId: string, insights: PatientInsights): Decisions {
  try {
    const raw = localStorage.getItem(PREFIX + scanId)
    if (!raw) return {}
    const stored = JSON.parse(raw) as { fingerprint?: string; decisions?: Decisions }
    if (stored.fingerprint !== fingerprint(insights) || !stored.decisions) return {}
    const valid = new Set(predictionKeys(insights))
    return Object.fromEntries(Object.entries(stored.decisions).filter(([k]) => valid.has(k)))
  } catch {
    return {} // unreadable or blocked storage: start with no decisions
  }
}

export function saveReview(scanId: string, insights: PatientInsights, decisions: Decisions): void {
  try {
    if (Object.keys(decisions).length === 0) {
      localStorage.removeItem(PREFIX + scanId)
      return
    }
    const payload = { fingerprint: fingerprint(insights), decisions, updatedAt: new Date().toISOString() }
    localStorage.setItem(PREFIX + scanId, JSON.stringify(payload))
  } catch {
    // storage full or blocked: the decisions still work for this session
  }
}

export interface ReviewSummary {
  total: number
  approved: number
  denied: number
  pending: number
}

export function summarize(insights: PatientInsights, decisions: Decisions): ReviewSummary {
  const keys = predictionKeys(insights)
  const approved = keys.filter((k) => decisions[k] === 'approved').length
  const denied = keys.filter((k) => decisions[k] === 'denied').length
  return { total: keys.length, approved, denied, pending: keys.length - approved - denied }
}
