import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'

// 04:10 in Warsaw; Mama gave Nurofen at 02:10
async function setup() {
  const f = await twoParents('2026-12-18T03:10:00Z')
  const nurofenId = await f.mama.saveMedication({
    childId: f.zosia.id, name: 'Nurofen', kind: 'lek', dose: '5 ml', note: null, cabinetItemId: null,
    isPrn: true, minIntervalMinutes: 360, maxPerDay: 4, schedule: null,
  })
  await f.mama.givePrn({ childId: f.zosia.id, medicationId: nurofenId, cabinetItemId: null, name: 'Nurofen', dose: '5 ml', givenAt: '2026-12-18T01:10:00.000Z' })
  await f.mama.saveCabinetItem({ name: 'Paracetamol (stary)', expiresOn: '2026-11-01', tags: ['gorączka'], note: null })
  return { ...f, nurofenId }
}

const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: '💊 Podaj teraz' }))
  return screen.getByRole('dialog', { name: 'Podaj teraz' })
}

test('Today lists recent as-needed doses with the time until the next one', async () => {
  const { tata, now } = await setup()
  render(<Main api={tata} now={now} />)
  expect(await screen.findByText('02:10 Nurofen 5 ml – Mama')).toBeInTheDocument()
  expect(screen.getByText('⏱ następna możliwa za 4 h')).toBeInTheDocument()
})

test('giving too soon asks for confirmation; cancel saves nothing, confirm saves once', async () => {
  const { tata, mama, now } = await setup()
  const user = userEvent.setup()
  render(<Main api={tata} now={now} />)
  let sheet = await openSheet(user)
  await user.click(within(sheet).getByRole('button', { name: /^Nurofen/ }))
  expect(within(sheet).getByLabelText('Dawka')).toHaveValue('5 ml')
  await user.click(within(sheet).getByRole('button', { name: 'Zapisz' }))
  expect(within(sheet).getByText(/Ostatnia dawka: 02:10 \(Mama\), 2 h temu/)).toBeInTheDocument()
  expect(within(sheet).getByText(/Minimalny odstęp: 6 h/)).toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: 'Anuluj' }))
  expect((await mama.loadAll()).prnDoses).toHaveLength(1)

  sheet = await openSheet(user)
  await user.click(within(sheet).getByRole('button', { name: /^Nurofen/ }))
  await user.click(within(sheet).getByRole('button', { name: 'Zapisz' }))
  await user.click(within(sheet).getByRole('button', { name: 'Tak, podaj' }))
  expect((await mama.loadAll()).prnDoses).toHaveLength(2)
  expect(await screen.findByText('04:10 Nurofen 5 ml – Tata')).toBeInTheDocument()
})

test('expired cabinet items are marked in the list', async () => {
  const { tata, now } = await setup()
  const user = userEvent.setup()
  render(<Main api={tata} now={now} />)
  const sheet = await openSheet(user)
  expect(within(sheet).getByRole('button', { name: /Paracetamol \(stary\).*⚠ Przeterminowany/ })).toBeInTheDocument()
})

test('"15 min temu" records the dose 15 minutes in the past', async () => {
  const { tata, mama, now } = await setup()
  const user = userEvent.setup()
  render(<Main api={tata} now={now} />)
  const sheet = await openSheet(user)
  await user.click(within(sheet).getByRole('button', { name: /Paracetamol/ }))
  await user.type(within(sheet).getByLabelText('Dawka'), '120 mg')
  await user.click(within(sheet).getByRole('button', { name: '15 min temu' }))
  await user.click(within(sheet).getByRole('button', { name: 'Zapisz' }))
  const saved = (await mama.loadAll()).prnDoses.find((p) => p.name === 'Paracetamol (stary)')!
  expect(saved.givenAt).toBe('2026-12-18T02:55:00.000Z')
  expect(saved.dose).toBe('120 mg')
})

test('the button is disabled without a connection', async () => {
  const { backend, tata, now } = await setup()
  render(<Main api={tata} now={now} />)
  await screen.findByRole('button', { name: '💊 Podaj teraz' })
  backend.setLive(false)
  expect(await screen.findByRole('button', { name: '💊 Podaj teraz' })).toBeDisabled()
})
