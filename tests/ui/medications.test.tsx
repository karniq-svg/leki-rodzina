import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import type { MedicationInput } from '../../src/data/api.ts'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'

beforeEach(() => { window.location.hash = '#/leki' })

async function setup() {
  const f = await twoParents('2026-12-18T09:00:00Z')
  const saved: MedicationInput[] = []
  const api = { ...f.tata, saveMedication: (i: MedicationInput) => { saved.push(i); return f.tata.saveMedication(i) } }
  render(<Main api={api} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj lek' })
  return { ...f, saved }
}

test('the list shows each medicine with its plan', async () => {
  await setup()
  expect(screen.getByText('Antybiotyk · 5 ml')).toBeInTheDocument()
  expect(screen.getByText('codziennie 08:00, 14:00, 20:00')).toBeInTheDocument()
})

test('a new scheduled medicine is saved with its times and end date', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  expect(screen.getByLabelText('Dla kogo')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Nazwa'), 'Syrop')
  await user.type(screen.getByLabelText('Dawka'), '5')
  await user.click(screen.getByRole('button', { name: 'ml' }))
  expect(screen.getByLabelText('Dawka')).toHaveValue('5 ml')
  await user.type(screen.getByLabelText('Godzina 1'), '08:00')
  await user.click(screen.getByRole('button', { name: '+ Dodaj godzinę' }))
  await user.type(screen.getByLabelText('Godzina 2'), '20:00')
  expect(screen.getByLabelText('Od')).toHaveValue('2026-12-18')
  await user.type(screen.getByLabelText('Do (opcjonalnie)'), '2026-12-24')
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ name: 'Syrop', dose: '5 ml', kind: 'lek', isPrn: false,
    schedule: { times: ['08:00', '20:00'], weekdays: null, startDate: '2026-12-18', endDate: '2026-12-24' } })
  expect(await screen.findByText('Syrop · 5 ml')).toBeInTheDocument()
  expect(screen.getByText('codziennie 08:00, 20:00 · do 24.12')).toBeInTheDocument()
})

test('as-needed medicine has no times and stores the interval in minutes', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Nurofen')
  await user.type(screen.getByLabelText('Dawka'), '5 ml')
  await user.click(screen.getByLabelText('W razie potrzeby (doraźnie)'))
  expect(screen.queryByLabelText('Godzina 1')).not.toBeInTheDocument()
  expect(screen.getByText('Wartości wpisujesz Ty – aplikacja nie podpowiada dawkowania.')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Minimalny odstęp (godziny)'), '6')
  await user.type(screen.getByLabelText('Maks. dawek na dobę'), '4')
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0]).toMatchObject({ isPrn: true, minIntervalMinutes: 360, maxPerDay: 4, schedule: null })
  expect(await screen.findByText('w razie potrzeby')).toBeInTheDocument()
})

test('selected weekdays are saved as ISO numbers', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Witamina D')
  await user.type(screen.getByLabelText('Dawka'), '1 kropla')
  await user.click(screen.getByLabelText('Suplement'))
  await user.type(screen.getByLabelText('Godzina 1'), '08:00')
  await user.click(screen.getByLabelText('Wybrane dni'))
  await user.click(screen.getByLabelText('pn'))
  await user.click(screen.getByLabelText('śr'))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0]).toMatchObject({ kind: 'suplement', schedule: { weekdays: [1, 3] } })
  expect(await screen.findByText('pn, śr · 08:00')).toBeInTheDocument()
})

test('missing fields are explained', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(screen.getByText('Podaj nazwę')).toBeInTheDocument()
  expect(screen.getByText('Podaj dawkę')).toBeInTheDocument()
  expect(screen.getByText('Dodaj co najmniej jedną godzinę')).toBeInTheDocument()
  expect(saved).toHaveLength(0)
})

test('editing a scheduled medicine warns that the change applies from now; ending moves it to Zakończone', async () => {
  await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Antybiotyk · 5 ml/ }))
  expect(screen.getByText('Zmiana planu obowiązuje od teraz. Historia podanych dawek się nie zmienia.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Zakończ przyjmowanie' }))
  await user.click(screen.getByRole('button', { name: 'Tak, zakończ' }))
  const ended = await screen.findByRole('region', { name: 'Zakończone' })
  expect(within(ended).getByText('Antybiotyk · 5 ml')).toBeInTheDocument()
})

test('editing only the dose keeps the plan (no schedule sent)', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Antybiotyk · 5 ml/ }))
  expect(screen.getByLabelText('Godzina 1')).toHaveValue('08:00')
  await user.clear(screen.getByLabelText('Dawka'))
  await user.type(screen.getByLabelText('Dawka'), '6 ml')
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0]).toMatchObject({ dose: '6 ml', schedule: null })
  expect(await screen.findByText('Antybiotyk · 6 ml')).toBeInTheDocument()
})

test('changing the hours of an existing medicine sends the new plan', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Antybiotyk · 5 ml/ }))
  await user.click(screen.getByRole('button', { name: 'Usuń godzinę 2' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0].schedule).toMatchObject({ times: ['08:00', '20:00'], startDate: '2026-12-18' })
  expect(await screen.findByText('codziennie 08:00, 20:00')).toBeInTheDocument()
})

test('dose unit buttons use short forms that fit one row on a phone', async () => {
  await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  const units = screen.getByRole('group', { name: 'Jednostka dawki' })
  expect(within(units).getAllByRole('button').map((b) => b.textContent)).toEqual(['ml', 'tabl.', 'kr.', 'kaps.', 'sasz.'])
  await user.type(screen.getByLabelText('Dawka'), '1')
  await user.click(within(units).getByRole('button', { name: 'kaps.' }))
  expect(screen.getByLabelText('Dawka')).toHaveValue('1 kaps.')
})

test('a medicine can be due at any time of the day, with an optional reminder hour', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Witamina D')
  await user.type(screen.getByLabelText('Dawka'), '1 kr.')
  await user.click(screen.getByRole('radio', { name: 'O dowolnej porze dnia' }))
  expect(screen.queryByLabelText('Godzina 1')).toBeNull()
  await user.type(screen.getByLabelText('Przypomnij, jeśli nie podano do (opcjonalnie)'), '20:00')
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0].schedule).toMatchObject({ times: [], anytime: true, remindAt: '20:00' })
  expect(await screen.findByText('codziennie · w ciągu dnia, przypomnienie 20:00')).toBeInTheDocument()
})

test('without a reminder hour an any-time medicine has no reminder', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Probiotyk')
  await user.type(screen.getByLabelText('Dawka'), '1 kaps.')
  await user.click(screen.getByRole('radio', { name: 'O dowolnej porze dnia' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0].schedule).toMatchObject({ times: [], anytime: true, remindAt: null })
  expect(await screen.findByText('codziennie · w ciągu dnia')).toBeInTheDocument()
})

test('going back to fixed hours needs a time again', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj lek' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Syrop')
  await user.type(screen.getByLabelText('Dawka'), '5 ml')
  await user.click(screen.getByRole('radio', { name: 'O dowolnej porze dnia' }))
  await user.click(screen.getByRole('radio', { name: 'O stałych godzinach' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(screen.getByText('Dodaj co najmniej jedną godzinę')).toBeInTheDocument()
  expect(saved).toHaveLength(0)
})

test('changing a timed medicine to any time of the day saves a new plan', async () => {
  const { saved } = await setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Antybiotyk/ }))
  await user.click(screen.getByRole('radio', { name: 'O dowolnej porze dnia' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(saved[0].schedule).toMatchObject({ times: [], anytime: true, remindAt: null })
})
