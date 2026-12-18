import type { PrnDose } from './types.ts'

const MIN = 60_000
const DAY = 24 * 60 * MIN

export type PrnLimits = { minIntervalMinutes: number | null; maxPerDay: number | null }
export type PrnCheck = {
  lastDose: PrnDose | null
  tooSoon: boolean
  nextPossibleAt: Date | null
  countLast24h: number
  overDailyLimit: boolean
}

/**
 * Warnings before giving an as-needed dose. `history` must already be limited
 * to one child and one medicine (see sameMedicine).
 */
export function prnCheck(limits: PrnLimits, history: PrnDose[], at: Date): PrnCheck {
  const t = at.getTime()
  const lastDose = history.reduce<PrnDose | null>(
    (best, d) => (best === null || Date.parse(d.givenAt) > Date.parse(best.givenAt) ? d : best), null)
  const countLast24h = history.filter((d) => {
    const g = Date.parse(d.givenAt)
    return g > t - DAY && g <= t
  }).length
  const nextPossibleAt = lastDose && limits.minIntervalMinutes
    ? new Date(Date.parse(lastDose.givenAt) + limits.minIntervalMinutes * MIN)
    : null
  return {
    lastDose,
    tooSoon: nextPossibleAt !== null && t < nextPossibleAt.getTime(),
    nextPossibleAt,
    countLast24h,
    overDailyLimit: limits.maxPerDay !== null && countLast24h >= limits.maxPerDay,
  }
}

export function sameMedicine(d: PrnDose, medicationId: string | null, cabinetItemId: string | null): boolean {
  return medicationId !== null ? d.medicationId === medicationId : d.cabinetItemId === cabinetItemId
}

/** '3 h 50 min', '45 min', '1 h' (rounded up, so a wait never reads as 0 min). */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / MIN))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}
