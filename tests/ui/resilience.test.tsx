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
