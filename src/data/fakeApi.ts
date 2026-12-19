// In-memory backend with the same behaviour as the real one (used by tests and the ?demo=1 mode).
import { startOfLocalDay } from '@domain/time.ts'
import type { CabinetItem, Child, DoseEvent, Medication, Member, PrnDose, Schedule } from '@domain/types.ts'
import type { Api, FamilySnapshot, MarkResult } from './api.ts'

export const FAKE_CODE = '123456'

type Store = {
  users: Map<string, string> // email -> userId
  members: (Member & { familyId: string })[]
  invites: { code: string; familyId: string; expiresAt: number }[]
  children: (Child & { familyId: string })[]
  medications: (Medication & { familyId: string })[]
  schedules: (Schedule & { familyId: string })[]
  events: (DoseEvent & { familyId: string })[]
  prnDoses: (PrnDose & { familyId: string })[]
  cabinetItems: (CabinetItem & { familyId: string })[]
  subscriptions: { memberId: string; endpoint: string }[]
}

export type FakeBackend = {
  store: Store
  client(userId?: string): Api
  setLive(live: boolean): void
  notify(): void
}

let seq = 0
const id = (p: string) => `${p}-${++seq}`
const strip = <T extends { familyId: string }>({ familyId: _f, ...rest }: T) => rest

export function createFakeBackend(opts: { now?: () => Date } = {}): FakeBackend {
  const now = opts.now ?? (() => new Date())
  const store: Store = { users: new Map(), members: [], invites: [], children: [], medications: [], schedules: [], events: [], prnDoses: [], cabinetItems: [], subscriptions: [] }
  const listeners = new Set<{ onChange: () => void; onStatus: (live: boolean) => void }>()
  let live = true
  const notify = () => listeners.forEach((l) => l.onChange())

  function client(initialUser?: string): Api {
    let userId: string | null = initialUser ?? null
    let pendingEmail: string | null = null
    const me = () => store.members.find((m) => m.userId === userId) ?? null
    const fam = () => {
      const m = me()
      if (!m) throw new Error('not_allowed')
      return m.familyId
    }
    const mine = <T extends { familyId: string }>(rows: T[]) => rows.filter((r) => r.familyId === fam())
    const changed = <T>(v: T): T => { notify(); return v }

    return {
      async session() { return userId ? { userId } : null },
      async sendCode(email) { pendingEmail = email.trim().toLowerCase() },
      async verifyCode(email, code) {
        if (code.trim() !== FAKE_CODE || pendingEmail !== email.trim().toLowerCase()) throw new Error('bad_code')
        const key = email.trim().toLowerCase()
        if (!store.users.has(key)) store.users.set(key, id('user'))
        userId = store.users.get(key)!
      },
      async signOut() { userId = null },
      async myMember() {
        const m = me()
        return m ? { id: m.id, userId: m.userId, displayName: m.displayName } : null
      },
      async createFamily(displayName) {
        if (me()) throw new Error('already_member')
        store.members.push({ id: id('member'), userId: userId!, displayName: displayName.trim(), familyId: id('family') })
        notify()
      },
      async joinFamily(code, displayName) {
        if (me()) throw new Error('already_member')
        const i = store.invites.findIndex((x) => x.code === code.trim() && x.expiresAt > now().getTime())
        if (i < 0) throw new Error('invalid_code')
        const [inv] = store.invites.splice(i, 1)
        store.members.push({ id: id('member'), userId: userId!, displayName: displayName.trim(), familyId: inv.familyId })
        notify()
      },

      async loadAll(): Promise<FamilySnapshot> {
        const m = me()
        if (!m) throw new Error('not_allowed')
        const clone = <T>(v: T): T => structuredClone(v)
        return clone({
          me: { id: m.id, userId: m.userId, displayName: m.displayName, ...(m.prefs ? { prefs: m.prefs } : {}) },
          members: mine(store.members).map(({ familyId: _f, ...r }) => r),
          children: mine(store.children).map(strip),
          medications: mine(store.medications).map(strip),
          schedules: mine(store.schedules).map(strip),
          events: mine(store.events).map(strip),
          prnDoses: mine(store.prnDoses).map(strip),
          cabinetItems: mine(store.cabinetItems).map(strip),
        })
      },
      subscribe(onChange, onStatus) {
        const l = { onChange, onStatus }
        listeners.add(l)
        onStatus(live)
        return () => listeners.delete(l)
      },
      async markDose(medicationId, scheduledFor, status): Promise<MarkResult> {
        const existing = store.events.find((e) => e.medicationId === medicationId && Date.parse(e.scheduledFor) === Date.parse(scheduledFor))
        if (existing) return { ok: false, conflict: strip(existing) }
        // Mirrors the DB trigger: the dose amount is stored with the record.
        const dose = store.medications.find((m) => m.id === medicationId)?.dose ?? null
        store.events.push({ id: id('event'), medicationId, scheduledFor: new Date(scheduledFor).toISOString(), status, byMemberId: me()!.id, at: now().toISOString(), dose, familyId: fam() })
        return changed({ ok: true })
      },
      async undoDose(eventId) {
        const i = store.events.findIndex((e) => e.id === eventId && e.byMemberId === me()?.id && now().getTime() - Date.parse(e.at) < 600_000)
        if (i >= 0) store.events.splice(i, 1)
        notify()
      },
      async givePrn(input) {
        store.prnDoses.push({ ...input, id: id('prn'), createdAt: now().toISOString(), byMemberId: me()!.id, familyId: fam() })
        notify()
      },
      async undoPrn(prnId) {
        const i = store.prnDoses.findIndex((p) => p.id === prnId && p.byMemberId === me()?.id && now().getTime() - Date.parse(p.createdAt) < 600_000)
        if (i >= 0) store.prnDoses.splice(i, 1)
        notify()
      },
      async saveMedication({ schedule, id: medId, ...fields }) {
        const familyId = fam()
        let mid = medId
        if (mid) Object.assign(store.medications.find((m) => m.id === mid)!, fields)
        else {
          mid = id('med')
          store.medications.push({ ...fields, id: mid, endedAt: null, familyId })
        }
        if (schedule) {
          const had = store.schedules.some((s) => s.medicationId === mid)
          const at = now().toISOString()
          store.schedules.filter((s) => s.medicationId === mid && s.validTo === null).forEach((s) => { s.validTo = at })
          store.schedules.push({
            id: id('sched'), medicationId: mid, ...schedule, times: [...new Set(schedule.times)].sort(),
            validFrom: had ? at : startOfLocalDay(schedule.startDate).toISOString(), validTo: null, familyId,
          })
        }
        return changed(mid)
      },
      async endMedication(medId) {
        const at = now().toISOString()
        const m = mine(store.medications).find((x) => x.id === medId)
        if (!m) throw new Error('not_allowed')
        m.endedAt = at
        store.schedules.filter((s) => s.medicationId === medId && s.validTo === null).forEach((s) => { s.validTo = at })
        notify()
      },
      async saveChild(c) {
        if (c.id) Object.assign(mine(store.children).find((x) => x.id === c.id)!, c)
        else store.children.push({ ...c, id: id('child'), familyId: fam() })
        notify()
      },
      async saveCabinetItem(item) {
        if (item.id) Object.assign(mine(store.cabinetItems).find((x) => x.id === item.id)!, item)
        else store.cabinetItems.push({ ...item, id: id('item'), familyId: fam() })
        notify()
      },
      async deleteCabinetItem(itemId) {
        store.cabinetItems = store.cabinetItems.filter((x) => !(x.id === itemId && x.familyId === fam()))
        // Mirrors the DB: medications.cabinet_item_id references cabinet_items on delete set null.
        store.medications.filter((m) => m.cabinetItemId === itemId && m.familyId === fam()).forEach((m) => { m.cabinetItemId = null })
        notify()
      },
      async createInvite() {
        const familyId = fam()
        store.invites = store.invites.filter((i) => i.familyId !== familyId)
        const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
        const expiresAt = now().getTime() + 24 * 3600_000
        store.invites.push({ code, familyId, expiresAt })
        return { code, expiresAt: new Date(expiresAt).toISOString() }
      },
      async removeMember(memberId) {
        const familyId = fam()
        const before = store.members.length
        store.members = store.members.filter((m) => !(m.id === memberId && m.familyId === familyId))
        if (store.members.length === before) throw new Error('not_allowed')
        // like the database: history stays, without the name; their phones stop getting notifications
        for (const e of store.events) if (e.byMemberId === memberId) e.byMemberId = null
        for (const p of store.prnDoses) if (p.byMemberId === memberId) p.byMemberId = null
        store.subscriptions = store.subscriptions.filter((s) => s.memberId !== memberId)
        notify()
      },
      async saveMyNotifyPrefs(p) {
        const m = me()
        if (!m) throw new Error('not_allowed')
        m.prefs = structuredClone(p)
        notify()
      },
      async renameMe(displayName) {
        me()!.displayName = displayName.trim()
        notify()
      },
      async savePushSubscription(sub) {
        store.subscriptions = store.subscriptions.filter((s) => s.endpoint !== sub.endpoint)
        store.subscriptions.push({ memberId: me()!.id, endpoint: sub.endpoint! })
      },
      async sendTestPush() {
        return store.subscriptions.filter((s) => s.memberId === me()?.id).length
      },
    }
  }

  return {
    store,
    client,
    setLive(v) { live = v; listeners.forEach((l) => l.onStatus(v)) },
    notify,
  }
}
