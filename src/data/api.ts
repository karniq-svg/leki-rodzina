import type { CabinetItem, Child, DoseEvent, HHMM, ISODate, Medication, Member, NotifyPrefs, PrnDose, Schedule } from '@domain/types.ts'

export type FamilySnapshot = {
  me: Member
  members: Member[]
  children: Child[]
  medications: Medication[]
  schedules: Schedule[]
  events: DoseEvent[] // last 366 days
  prnDoses: PrnDose[] // last 366 days
  cabinetItems: CabinetItem[]
}

export type MarkResult = { ok: true } | { ok: false; conflict: DoseEvent }

export type ScheduleInput = {
  times: HHMM[]; weekdays: number[] | null; startDate: ISODate; endDate: ISODate | null
  anytime?: boolean; remindAt?: HHMM | null // any time of the day: times is empty
}
export type MedicationInput = Omit<Medication, 'id' | 'endedAt'> & { id?: string; schedule: ScheduleInput | null }
export type PrnInput = Omit<PrnDose, 'id' | 'createdAt' | 'byMemberId'>

/** Error codes thrown as Error(message) by the API. */
export type ApiErrorCode = 'bad_code' | 'invalid_code' | 'too_many_attempts' | 'already_member' | 'not_allowed'

export interface AuthApi {
  session(): Promise<{ userId: string } | null>
  sendCode(email: string): Promise<void>
  verifyCode(email: string, code: string): Promise<void> // throws Error('bad_code')
  signOut(): Promise<void>
  myMember(): Promise<Member | null>
  createFamily(displayName: string): Promise<void>
  joinFamily(code: string, displayName: string): Promise<void> // throws Error('invalid_code' | 'too_many_attempts')
}

export interface FamilyApi {
  loadAll(): Promise<FamilySnapshot>
  subscribe(onChange: () => void, onStatus: (live: boolean) => void): () => void
  markDose(medicationId: string, scheduledFor: string, status: 'given' | 'skipped'): Promise<MarkResult>
  undoDose(eventId: string): Promise<void>
  givePrn(input: PrnInput): Promise<void>
  undoPrn(id: string): Promise<void>
  saveMedication(input: MedicationInput): Promise<string>
  endMedication(id: string): Promise<void>
  saveChild(c: Omit<Child, 'id'> & { id?: string }): Promise<void>
  saveCabinetItem(i: Omit<CabinetItem, 'id'> & { id?: string }): Promise<void>
  deleteCabinetItem(id: string): Promise<void>
  createInvite(): Promise<{ code: string; expiresAt: string }>
  removeMember(id: string): Promise<void>
  renameMe(displayName: string): Promise<void>
  saveMyNotifyPrefs(p: NotifyPrefs): Promise<void> // own row only
  savePushSubscription(sub: PushSubscriptionJSON): Promise<void>
  sendTestPush(): Promise<number>
}

export type Api = AuthApi & FamilyApi
