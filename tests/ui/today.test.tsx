import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { Main } from '../../src/screens/Main.tsx'
import { Today } from '../../src/screens/Today.tsx'
import { twoParents } from './fixtures.ts'

const row = (scope: HTMLElement, time: string) => within(scope).getByText(time).closest('li') as HTMLElement

test('past unmarked doses today are late, later ones are not', async () => {
  const { mama, now } = await twoParents()
  render(<Main api={mama} now={now} />)
  expect(await screen.findByText(/^Dziś, piątek, 18 grudnia$/)).toBeInTheDocument()
  const main = screen.getByRole('main')
  expect(within(row(main, '08:00')).getByText('Spóźniona')).toBeInTheDocument()
  expect(within(row(main, '14:00')).getByText('Spóźniona')).toBeInTheDocument()
  expect(within(row(main, '20:00')).queryByText('Spóźniona')).not.toBeInTheDocument()
})

test("one parent marks a dose and the other parent's screen shows it", async () => {
  const { mama, tata, now } = await twoParents()
  const user = userEvent.setup()
  const a = render(<Main api={mama} now={now} />)
  const b = render(<Main api={tata} now={now} />)
  await within(a.container).findAllByText('14:00')
  await user.click(within(row(a.container, '14:00')).getByRole('button', { name: 'Podane' }))
  expect(await within(a.container).findByText('✓ Podane – Mama 14:30')).toBeInTheDocument()
  expect(await within(b.container).findByText('✓ Podane – Mama 14:30')).toBeInTheDocument()
  expect(within(row(a.container, '14:00')).getByRole('button', { name: 'Cofnij' })).toBeInTheDocument()
  expect(within(row(b.container, '14:00')).queryByRole('button', { name: 'Cofnij' })).not.toBeInTheDocument()
})

test('a stale screen cannot record the same dose twice', async () => {
  const { mama, tata, now, antibioticId } = await twoParents()
  const staleSnap = await tata.loadAll()
  await mama.markDose(antibioticId, '2026-12-18T13:00:00.000Z', 'given')
  const user = userEvent.setup()
  render(<Today snap={staleSnap} api={tata} online now={now()} reload={async () => {}} />)
  await user.click(within(row(screen.getByRole('main'), '14:00')).getByRole('button', { name: 'Podane' }))
  expect(await screen.findByText('Ta dawka została już podana przez Mama o 14:30')).toBeInTheDocument()
  const snap = await mama.loadAll()
  expect(snap.events).toHaveLength(1)
})

test('undo removes the mark', async () => {
  const { mama, now } = await twoParents()
  const user = userEvent.setup()
  render(<Main api={mama} now={now} />)
  await screen.findAllByText('14:00')
  await user.click(within(row(screen.getByRole('main'), '14:00')).getByRole('button', { name: 'Pomiń' }))
  expect(await screen.findByText('Pominięte – Mama 14:30')).toBeInTheDocument()
  await user.click(within(row(screen.getByRole('main'), '14:00')).getByRole('button', { name: 'Cofnij' }))
  await waitFor(() => expect(within(row(screen.getByRole('main'), '14:00')).getByRole('button', { name: 'Podane' })).toBeInTheDocument())
})

test('without a live connection marking is disabled and a banner explains why', async () => {
  const { backend, mama, now } = await twoParents()
  render(<Main api={mama} now={now} />)
  await screen.findAllByText('14:00')
  backend.setLive(false)
  expect(await screen.findByText('Brak połączenia – nie można teraz oznaczać dawek')).toBeInTheDocument()
  for (const b of screen.getAllByRole('button', { name: 'Podane' })) expect(b).toBeDisabled()
})

test('expired linked cabinet item is flagged on the dose and listed below', async () => {
  const { mama, now, zosia, antibioticId } = await twoParents()
  await mama.saveCabinetItem({ name: 'Antybiotyk (butelka)', expiresOn: '2026-12-10', tags: [], note: null })
  const item = (await mama.loadAll()).cabinetItems[0]
  await mama.saveMedication({
    id: antibioticId, childId: zosia.id, name: 'Antybiotyk', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: item.id,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null, schedule: null,
  })
  render(<Main api={mama} now={now} />)
  expect((await screen.findAllByText('⚠ Lek w apteczce jest przeterminowany')).length).toBe(3)
  expect(screen.getByText('⚠ Apteczka: Antybiotyk (butelka) – termin ważności minął')).toBeInTheDocument()
})

test('a day without doses says so', async () => {
  const { mama, now } = await twoParents('2026-12-17T10:00:00Z')
  render(<Main api={mama} now={now} />)
  expect(await screen.findByText('Na dziś nie ma zaplanowanych dawek.')).toBeInTheDocument()
})

test('a quick double tap records the dose once, without a confusing message', async () => {
  const { mama, now } = await twoParents()
  const user = userEvent.setup()
  // a real network takes a moment: the second tap lands before the first one is saved
  const slow = { ...mama, markDose: async (...a: Parameters<typeof mama.markDose>) => {
    await new Promise((r) => setTimeout(r, 50))
    return mama.markDose(...a)
  } }
  render(<Main api={slow} now={now} />)
  await screen.findAllByText('14:00')
  await user.dblClick(within(row(screen.getByRole('main'), '14:00')).getByRole('button', { name: 'Podane' }))
  expect(await screen.findByText('✓ Podane – Mama 14:30')).toBeInTheDocument()
  expect(screen.queryByText(/Ta dawka została już/)).not.toBeInTheDocument()
})

test('after midnight a late-evening dose from yesterday can still be marked on Today', async () => {
  const f = await twoParents('2026-12-18T21:00:00Z')
  const id = await f.mama.saveMedication({
    childId: f.zosia.id, name: 'Syrop', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['23:30'], weekdays: null, startDate: '2026-12-18', endDate: null },
  })
  f.setNow('2026-12-18T23:05:00Z') // 00:05 on 19.12
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  const row = (await screen.findByText('wczoraj 23:30')).closest('li') as HTMLElement
  expect(within(row).getByText('Syrop')).toBeInTheDocument()
  expect(screen.queryByText('wczoraj 20:00')).not.toBeInTheDocument() // more than 4 h ago
  await user.click(within(row).getByRole('button', { name: 'Podane' }))
  expect((await f.mama.loadAll()).events.find((e) => e.medicationId === id)?.scheduledFor).toBe('2026-12-18T22:30:00.000Z')
  expect(await within(row).findByText(/✓ Podane – Tata/)).toBeInTheDocument()
})

test('an any-time dose shows "w ciągu dnia" and can be marked as given', async () => {
  const { mama, zosia, now } = await twoParents()
  await mama.saveMedication({
    childId: zosia.id, name: 'Witamina D', kind: 'suplement', dose: '1 kr.', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: [], weekdays: null, startDate: '2026-12-18', endDate: null, anytime: true, remindAt: null },
  })
  const user = userEvent.setup()
  render(<Main api={mama} now={now} />)
  const r = (await screen.findByText('w ciągu dnia')).closest('li') as HTMLElement
  expect(within(r).getByText(/Witamina D/)).toBeInTheDocument()
  expect(within(r).queryByText('Spóźniona')).toBeNull()
  await user.click(within(r).getByRole('button', { name: 'Podane' }))
  expect(await within(r).findByText('✓ Podane – Mama 14:30')).toBeInTheDocument()
})
