export type ISODate = string // 'YYYY-MM-DD', a Europe/Warsaw local date
export type HHMM = string // '08:00'

export type Member = { id: string; userId: string; displayName: string }
export type Child = { id: string; name: string; color: string }

export type Medication = {
  id: string
  childId: string
  name: string
  kind: 'lek' | 'suplement'
  dose: string
  note: string | null
  cabinetItemId: string | null
  isPrn: boolean
  minIntervalMinutes: number | null
  maxPerDay: number | null
  endedAt: string | null
}

export type Schedule = {
  id: string
  medicationId: string
  times: HHMM[]
  weekdays: number[] | null // ISO 1=Mon..7=Sun, null = every day
  startDate: ISODate
  endDate: ISODate | null
  validFrom: string // ISO instant
  validTo: string | null // ISO instant
}

export type DoseEvent = {
  id: string
  medicationId: string
  scheduledFor: string
  status: 'given' | 'skipped'
  byMemberId: string | null // null after the member was removed
  at: string
  dose?: string | null // amount when recorded (null for older records)
}

export type PlannedDose = { medicationId: string; childId: string; scheduledFor: string; localTime: HHMM }
export type DoseStatus = 'given' | 'skipped' | 'upcoming' | 'late' | 'missed'
export type DayStatus = 'none' | 'planned' | 'ok' | 'missed'

export type PrnDose = {
  id: string
  childId: string
  medicationId: string | null
  cabinetItemId: string | null
  name: string
  dose: string
  givenAt: string
  createdAt: string
  byMemberId: string | null
}

export type CabinetItem = { id: string; name: string; expiresOn: ISODate; tags: string[]; note: string | null }
