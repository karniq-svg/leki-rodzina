import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'

test('changes made while the live connection was down appear after it reconnects', async () => {
  const { backend, mama, now } = await twoParents('2026-12-18T05:00:00Z')
  render(<Main api={mama} now={now} />)
  await screen.findAllByText('08:00')
  backend.setLive(false)
  // a change that this phone never hears about (it happened while disconnected)
  backend.store.children[0].name = 'Zosia Maria'
  backend.setLive(true)
  expect(await screen.findByText('Zosia Maria')).toBeInTheDocument()
})

test('if data cannot be loaded the app says so and can retry', async () => {
  const { mama, now } = await twoParents()
  let fail = true
  const flaky = { ...mama, loadAll: () => (fail ? Promise.reject(new Error('offline')) : mama.loadAll()) }
  render(<Main api={flaky} now={now} />)
  expect(await screen.findByText('Nie udało się wczytać danych. Sprawdź połączenie z internetem.')).toBeInTheDocument()
  fail = false
  await userEvent.setup().click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findAllByText('14:00')).not.toHaveLength(0)
})

test('if the app cannot start (no connection) it says so and can retry', async () => {
  const { mama } = await twoParents()
  let fail = true
  const flaky = { ...mama, session: () => (fail ? Promise.reject(new Error('offline')) : mama.session()) }
  render(<App api={flaky} />)
  expect(await screen.findByText('Nie udało się połączyć. Sprawdź połączenie z internetem.')).toBeInTheDocument()
  fail = false
  await userEvent.setup().click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findByRole('navigation')).toBeInTheDocument()
})

test('removing a member keeps their history but without their name, like the database', async () => {
  const { mama, tata, antibioticId } = await twoParents()
  await tata.markDose(antibioticId, '2026-12-18T07:00:00.000Z', 'given')
  const tataId = (await tata.loadAll()).me.id
  await tata.savePushSubscription({ endpoint: 'https://push/tata', keys: { p256dh: 'k', auth: 'a' } })
  await mama.removeMember(tataId)
  const snap = await mama.loadAll()
  expect(snap.events[0].byMemberId).toBeNull()
  expect(snap.members.map((m) => m.displayName)).toEqual(['Mama'])
})

/** Tata's phone with no realtime events (e.g. the socket died while the app slept), but still reported as live. */
const silent = (api: Awaited<ReturnType<typeof twoParents>>['tata']) => ({
  ...api,
  subscribe: (_onChange: () => void, onStatus: (live: boolean) => void) => { onStatus(true); return () => {} },
})

test('coming back to the app (visible again) reloads the data', async () => {
  const f = await twoParents('2026-12-18T07:30:00Z')
  render(<Main api={silent(f.tata)} now={f.now} />)
  await screen.findByText('08:00')
  f.setNow('2026-12-18T07:05:00Z')
  await f.mama.markDose(f.antibioticId, '2026-12-18T07:00:00.000Z', 'given')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(await screen.findByText(/✓ Podane – Mama/)).toBeInTheDocument()
})

test('going back online reloads the data', async () => {
  const f = await twoParents('2026-12-18T07:30:00Z')
  render(<Main api={silent(f.tata)} now={f.now} />)
  await screen.findByText('08:00')
  await f.mama.markDose(f.antibioticId, '2026-12-18T07:00:00.000Z', 'skipped')
  window.dispatchEvent(new Event('online'))
  expect(await screen.findByText(/Pominięte – Mama/)).toBeInTheDocument()
})

test('the first live connection reloads, so a change made during start-up is not missed', async () => {
  const f = await twoParents('2026-12-18T07:30:00Z')
  let calls = 0
  const api = { ...f.tata, loadAll: () => { calls++; return f.tata.loadAll() } }
  render(<Main api={api} now={f.now} />)
  await screen.findByText('08:00')
  await new Promise((r) => setTimeout(r, 20))
  expect(calls).toBeGreaterThanOrEqual(2)
})

test('"Podaj teraz" checks the latest doses before saving, even if the screen missed an update', async () => {
  const f = await twoParents('2026-12-18T03:10:00Z')
  const id = await f.mama.saveMedication({
    childId: f.zosia.id, name: 'Nurofen', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: true, minIntervalMinutes: 360, maxPerDay: 4, schedule: null,
  })
  const user = userEvent.setup()
  render(<Main api={silent(f.tata)} now={f.now} />)
  await user.click(await screen.findByRole('button', { name: '💊 Podaj teraz' }))
  await f.mama.givePrn({ childId: f.zosia.id, medicationId: id, cabinetItemId: null, name: 'Nurofen', dose: '5 ml', givenAt: '2026-12-18T03:00:00.000Z' })
  await user.click(screen.getByRole('button', { name: /^Nurofen/ }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(await screen.findByText(/Ostatnia dawka: 04:00 \(Mama\), 10 min temu/)).toBeInTheDocument()
  expect((await f.mama.loadAll()).prnDoses).toHaveLength(1)
})

test('starting without a connection shows the last downloaded data, read-only, with the offline banner', async () => {
  const { mama } = await twoParents('2026-12-18T07:30:00Z')
  const first = render(<App api={mama} />)
  await screen.findByText('08:00')
  first.unmount()
  const offline = () => Promise.reject(new Error('offline'))
  const noNet = { ...mama, session: offline, myMember: offline, loadAll: offline,
    subscribe: (_c: () => void, onStatus: (live: boolean) => void) => { onStatus(false); return () => {} } }
  render(<App api={noNet} />)
  expect(await screen.findByText('08:00')).toBeInTheDocument()
  expect(screen.getByText('Brak połączenia – nie można teraz oznaczać dawek')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Podane' })[0]).toBeDisabled()
})

test('signing out forgets the saved data on this phone', async () => {
  const { mama } = await twoParents('2026-12-18T07:30:00Z')
  window.location.hash = '#/ustawienia'
  render(<App api={mama} />)
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Wyloguj' }))
  expect(await screen.findByLabelText('Adres e-mail')).toBeInTheDocument()
  expect(Object.keys(localStorage).filter((k) => k.startsWith('leki.'))).toEqual([])
  window.location.hash = ''
})
