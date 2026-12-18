import { createFakeBackend, FAKE_CODE } from '../../src/data/fakeApi.ts'
import type { Api } from '../../src/data/api.ts'

/** Mama and Tata in one family with Zosia and a daily antibiotic at 08:00, 14:00 and 20:00. */
export async function twoParents(nowIso = '2026-12-18T13:30:00Z') {
  let current = new Date(nowIso)
  const now = () => current
  const backend = createFakeBackend({ now })
  const login = async (email: string): Promise<Api> => {
    const c = backend.client()
    await c.sendCode(email)
    await c.verifyCode(email, FAKE_CODE)
    return c
  }
  const mama = await login('mama@example.com')
  await mama.createFamily('Mama')
  await mama.saveChild({ name: 'Zosia', color: '#2B8FD6' })
  const { code } = await mama.createInvite()
  const tata = await login('tata@example.com')
  await tata.joinFamily(code, 'Tata')
  const zosia = (await mama.loadAll()).children[0]
  const antibioticId = await mama.saveMedication({
    childId: zosia.id, name: 'Antybiotyk', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['08:00', '14:00', '20:00'], weekdays: null, startDate: '2026-12-18', endDate: null },
  })
  return { backend, mama, tata, zosia, antibioticId, now, setNow: (iso: string) => { current = new Date(iso) } }
}
