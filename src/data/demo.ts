import { addDays, localDate, zonedInstant } from '@domain/time.ts'
import type { Api } from './api.ts'
import { createFakeBackend, FAKE_CODE } from './fakeApi.ts'

/** Development only (`?demo=1`): an in-memory family with a week of history, signed in as Mama. */
export async function createDemoApi(now: () => Date = () => new Date()): Promise<Api> {
  let clock: Date | null = null
  const backend = createFakeBackend({ now: () => clock ?? now() })
  const login = async (email: string) => {
    const c = backend.client()
    await c.sendCode(email)
    await c.verifyCode(email, FAKE_CODE)
    return c
  }
  const mama = await login('mama@demo.local')
  await mama.createFamily('Mama')
  await mama.saveChild({ name: 'Zosia', color: '#2B8FD6' })
  await mama.saveChild({ name: 'Staś', color: '#2EB8A6' })
  const { code } = await mama.createInvite()
  const tata = await login('tata@demo.local')
  await tata.joinFamily(code, 'Tata')
  const [zosia, stas] = (await mama.loadAll()).children

  const today = localDate(now())
  const start = addDays(today, -6)
  await mama.saveCabinetItem({ name: 'Nurofen (syrop)', expiresOn: addDays(today, 120), tags: ['gorączka', 'ból'], note: 'otwarte 3.12' })
  await mama.saveCabinetItem({ name: 'Paracetamol (czopki)', expiresOn: addDays(today, -2), tags: ['gorączka'], note: null })
  await mama.saveCabinetItem({ name: 'Wapno', expiresOn: addDays(today, 300), tags: ['alergia'], note: null })
  const nurofenItem = (await mama.loadAll()).cabinetItems.find((i) => i.name === 'Nurofen (syrop)')!

  const antibiotic = await mama.saveMedication({
    childId: zosia.id, name: 'Antybiotyk', kind: 'lek', dose: '5 ml', note: 'po jedzeniu', cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['08:00', '14:00', '20:00'], weekdays: null, startDate: start, endDate: addDays(today, 3) },
  })
  const vitamin = await mama.saveMedication({
    childId: stas.id, name: 'Witamina D', kind: 'suplement', dose: '1 kropla', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['08:00'], weekdays: null, startDate: start, endDate: null },
  })
  const nurofen = await mama.saveMedication({
    childId: zosia.id, name: 'Nurofen', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: nurofenItem.id,
    isPrn: true, minIntervalMinutes: 360, maxPerDay: 4, schedule: null,
  })

  // History: every dose of the past days given, except one forgotten antibiotic dose two days ago.
  const mark = async (who: Api, medId: string, date: string, time: string, status: 'given' | 'skipped' = 'given') => {
    const at = zonedInstant(date, time)
    if (at.getTime() > now().getTime()) return
    clock = new Date(at.getTime() + 4 * 60_000)
    await who.markDose(medId, at.toISOString(), status)
  }
  for (let d = start; d <= today; d = addDays(d, 1)) {
    for (const t of ['08:00', '14:00', '20:00']) {
      if (d === addDays(today, -2) && t === '20:00') continue
      if (d === today && t !== '08:00') continue
      await mark(t === '14:00' ? tata : mama, antibiotic, d, t)
    }
    await mark(d === addDays(today, -4) ? tata : mama, vitamin, d, '08:00', d === addDays(today, -4) ? 'skipped' : 'given')
  }
  clock = new Date(now().getTime() - 3 * 3_600_000)
  await tata.givePrn({ childId: zosia.id, medicationId: nurofen, cabinetItemId: null, name: 'Nurofen', dose: '5 ml', givenAt: clock.toISOString() })
  clock = null
  return mama
}
