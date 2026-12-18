import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'

beforeEach(() => { window.location.hash = '#/apteczka' })

// Today is 18.12.2026 in Warsaw.
async function setup() {
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Wapno', expiresOn: '2027-01-12', tags: ['alergia'], note: null })
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  return { ...f, user }
}

const list = () => screen.getByRole('list', { name: 'Apteczka' })

async function addNurofen(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '+ Dodaj do apteczki' }))
  await user.type(screen.getByLabelText('Nazwa'), 'Nurofen (syrop)')
  await user.type(screen.getByLabelText('Data ważności'), '2026-12-18')
  await user.click(screen.getByRole('button', { name: '+ gorączka' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
}

test('rows show name, expiry date and tags; an item expiring today is marked expired', async () => {
  const { user, mama } = await setup()
  expect(within(list()).getByText('ważny do 12.01.2027')).toBeInTheDocument()
  await addNurofen(user)
  const row = within(list()).getByRole('button', { name: /Nurofen \(syrop\)/ })
  expect(within(row).getByText('Przeterminowany')).toBeInTheDocument()
  expect(within(row).getByText('gorączka')).toBeInTheDocument()
  expect(row.closest('li')).toHaveClass('expired')
  expect((await mama.loadAll()).cabinetItems.find((i) => i.name === 'Nurofen (syrop)'))
    .toMatchObject({ expiresOn: '2026-12-18', tags: ['gorączka'], note: null })
  // sorted by expiry date
  expect(within(list()).getAllByRole('button').map((b) => b.querySelector('.item-name')?.textContent)).toEqual(['Nurofen (syrop)', 'Wapno'])
})

test('a tag chip filters the list and a second tap clears it', async () => {
  const { user } = await setup()
  await addNurofen(user)
  const tags = screen.getByRole('group', { name: 'Tagi' })
  await user.click(within(tags).getByRole('button', { name: 'gorączka' }))
  expect(within(list()).queryByText('Wapno')).not.toBeInTheDocument()
  expect(within(list()).getByText('Nurofen (syrop)')).toBeInTheDocument()
  await user.click(within(tags).getByRole('button', { name: 'gorączka' }))
  expect(within(list()).getByText('Wapno')).toBeInTheDocument()
})

test('search ignores case and Polish letters', async () => {
  const { user } = await setup()
  await addNurofen(user)
  await user.type(screen.getByLabelText('Szukaj'), 'nuro')
  expect(within(list()).getByText('Nurofen (syrop)')).toBeInTheDocument()
  expect(within(list()).queryByText('Wapno')).not.toBeInTheDocument()
  await user.clear(screen.getByLabelText('Szukaj'))
  await user.type(screen.getByLabelText('Szukaj'), 'zzz')
  expect(screen.getByText('Nic nie znaleziono.')).toBeInTheDocument()
})

test('a free-text tag can be added and a tag removed', async () => {
  const { user, mama } = await setup()
  await user.click(within(list()).getByRole('button', { name: /Wapno/ }))
  await user.type(screen.getByLabelText('Nowy tag'), 'odporność{Enter}')
  await user.click(screen.getByRole('button', { name: 'Usuń tag alergia' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  expect((await mama.loadAll()).cabinetItems[0].tags).toEqual(['odporność'])
})

test('missing name or date is explained', async () => {
  const { user, mama } = await setup()
  await user.click(screen.getByRole('button', { name: '+ Dodaj do apteczki' }))
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  expect(screen.getByText('Podaj nazwę')).toBeInTheDocument()
  expect(screen.getByText('Podaj datę ważności')).toBeInTheDocument()
  expect((await mama.loadAll()).cabinetItems).toHaveLength(1)
})

test('delete asks for confirmation and clears the link from a medicine', async () => {
  const { user, mama, zosia } = await setup()
  const itemId = (await mama.loadAll()).cabinetItems[0].id
  const medId = await mama.saveMedication({ childId: zosia.id, name: 'Wapno', kind: 'suplement', dose: '1 tabletka', note: null,
    cabinetItemId: itemId, isPrn: true, minIntervalMinutes: null, maxPerDay: null, schedule: null })
  await user.click(within(list()).getByRole('button', { name: /Wapno/ }))
  await user.click(screen.getByRole('button', { name: 'Usuń' }))
  const confirm = screen.getByText('Usunąć Wapno z apteczki?').closest('.card') as HTMLElement
  await user.click(within(confirm).getByRole('button', { name: 'Anuluj' }))
  expect((await mama.loadAll()).cabinetItems).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Usuń' }))
  await user.click(screen.getByRole('button', { name: 'Tak, usuń' }))
  expect(await screen.findByText('Apteczka jest pusta. Dodaj pierwszy lek przyciskiem poniżej.')).toBeInTheDocument()
  const snap = await mama.loadAll()
  expect(snap.cabinetItems).toHaveLength(0)
  expect(snap.medications.find((m) => m.id === medId)!.cabinetItemId).toBeNull()
})
