import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'

beforeEach(() => { window.location.hash = '#/kalendarz' })

// Today is Friday 18.12.2026, 14:30 in Warsaw. Vitamin D daily at 08:00 from 15.12:
// 15.12 skipped, 16.12 never marked, 17.12 given by Tata at 08:05.
async function setup() {
  const f = await twoParents('2026-12-18T13:30:00Z')
  const vitId = await f.mama.saveMedication({
    childId: f.zosia.id, name: 'Witamina D', kind: 'suplement', dose: '1 kropla', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['08:00'], weekdays: null, startDate: '2026-12-15', endDate: null },
  })
  f.setNow('2026-12-15T07:10:00Z')
  await f.mama.markDose(vitId, '2026-12-15T07:00:00Z', 'skipped')
  f.setNow('2026-12-17T07:05:00Z')
  await f.tata.markDose(vitId, '2026-12-17T07:00:00Z', 'given')
  f.setNow('2026-12-17T19:30:00Z')
  await f.mama.givePrn({ childId: f.zosia.id, medicationId: null, cabinetItemId: null, name: 'Nurofen', dose: '5 ml', givenAt: '2026-12-17T19:30:00Z' })
  f.setNow('2026-12-18T13:30:00Z')
  return { ...f, vitId }
}

const day = (n: number) => screen.getByRole('button', { name: String(n) })

test('month grid starts on Monday with a Polish title and a status per day', async () => {
  const { tata, now } = await setup()
  render(<Main api={tata} now={now} />)
  expect(await screen.findByRole('heading', { name: 'grudzień 2026' })).toBeInTheDocument()
  expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd'])
  expect(day(1)).toHaveAttribute('data-col', '2') // 1.12.2026 is a Tuesday
  expect(day(14)).toHaveAttribute('data-status', 'none')
  expect(day(15)).toHaveAttribute('data-status', 'missed')
  expect(day(16)).toHaveAttribute('data-status', 'missed')
  expect(day(17)).toHaveAttribute('data-status', 'ok')
  expect(day(19)).toHaveAttribute('data-status', 'planned')
})

test('tapping a day lists its doses read-only, with who gave them, and the as-needed doses', async () => {
  const { tata, now } = await setup()
  const user = userEvent.setup()
  render(<Main api={tata} now={now} />)
  await user.click(await screen.findByRole('button', { name: '17' }))
  const details = screen.getByRole('region', { name: 'czwartek, 17 grudnia' })
  expect(within(details).getByText('✓ Podane – Tata 08:05')).toBeInTheDocument()
  expect(within(details).getByText('20:30 Nurofen 5 ml – Mama · doraźnie')).toBeInTheDocument()
  expect(within(details).queryByRole('button', { name: 'Podane' })).not.toBeInTheDocument()

  await user.click(day(16))
  expect(within(screen.getByRole('region', { name: 'środa, 16 grudnia' })).getByText('Pominięte – bez oznaczenia')).toBeInTheDocument()
})

test('arrows change the month', async () => {
  const { tata, now } = await setup()
  const user = userEvent.setup()
  render(<Main api={tata} now={now} />)
  await user.click(await screen.findByRole('button', { name: 'Następny miesiąc' }))
  expect(screen.getByRole('heading', { name: 'styczeń 2027' })).toBeInTheDocument()
  expect(day(1)).toHaveAttribute('data-col', '5') // 1.01.2027 is a Friday
  expect(day(4)).toHaveAttribute('data-status', 'planned')
  await user.click(screen.getByRole('button', { name: 'Poprzedni miesiąc' }))
  await user.click(screen.getByRole('button', { name: 'Poprzedni miesiąc' }))
  expect(screen.getByRole('heading', { name: 'listopad 2026' })).toBeInTheDocument()
})

test('with two children a filter limits the dots and the day list to one child', async () => {
  const f = await setup()
  await f.mama.saveChild({ name: 'Staś', color: '#2EB8A6' })
  const stas = (await f.mama.loadAll()).children.find((c) => c.name === 'Staś')!
  await f.mama.saveMedication({
    childId: stas.id, name: 'Probiotyk', kind: 'suplement', dose: '1 saszetka', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: ['09:00'], weekdays: null, startDate: '2026-12-15', endDate: null },
  })
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  await user.click(await screen.findByRole('button', { name: '17' }))
  expect(day(17)).toHaveAttribute('data-status', 'missed') // Staś's probiotic was never marked
  expect(screen.getByText('Probiotyk')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Zosia' }))
  expect(day(17)).toHaveAttribute('data-status', 'ok')
  expect(screen.queryByText('Probiotyk')).not.toBeInTheDocument()
  await user.click(within(screen.getByRole('group', { name: 'Domownik' })).getByRole('button', { name: 'Wszystkie' }))
  expect(screen.getByText('Probiotyk')).toBeInTheDocument()
})

test('a given dose keeps the amount it was given with after the medicine dose is changed', async () => {
  const f = await setup()
  const med = (await f.mama.loadAll()).medications.find((m) => m.id === f.vitId)!
  await f.mama.saveMedication({ ...med, dose: '2 krople', schedule: null })
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  await user.click(await screen.findByRole('button', { name: '17' }))
  const details = screen.getByRole('region', { name: 'czwartek, 17 grudnia' })
  expect(within(details).getByText('1 kropla')).toBeInTheDocument()
  await user.click(day(19))
  expect(within(screen.getByRole('region', { name: 'sobota, 19 grudnia' })).getByText('2 krople')).toBeInTheDocument()
})

test('an any-time dose is listed as "w ciągu dnia" in the day view', async () => {
  const f = await twoParents('2026-12-18T13:30:00Z')
  await f.mama.saveMedication({
    childId: f.zosia.id, name: 'Probiotyk', kind: 'suplement', dose: '1 kaps.', note: null, cabinetItemId: null,
    isPrn: false, minIntervalMinutes: null, maxPerDay: null,
    schedule: { times: [], weekdays: null, startDate: '2026-12-18', endDate: null, anytime: true, remindAt: '20:00' },
  })
  render(<Main api={f.mama} now={f.now} />)
  const li = (await screen.findByText('w ciągu dnia')).closest('li') as HTMLElement
  expect(within(li).getByText(/Probiotyk/)).toBeInTheDocument()
})
