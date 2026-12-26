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
  expect(within(list()).getByText('do 12.01.2027')).toBeInTheDocument()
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

async function setupWithUntagged(extra: { name: string; tags: string[] }[] = []) {
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Wapno', expiresOn: '2027-01-12', tags: ['alergia'], note: null })
  await f.mama.saveCabinetItem({ name: 'Maść', expiresOn: '2027-02-01', tags: [], note: null })
  await f.mama.saveCabinetItem({ name: 'Plaster', expiresOn: '2027-03-01', tags: [], note: null })
  for (const e of extra) await f.mama.saveCabinetItem({ name: e.name, expiresOn: '2027-04-01', tags: e.tags, note: null })
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  return { ...f, user, tags: () => screen.getByRole('group', { name: 'Tagi' }) }
}
const names = () => within(list()).getAllByRole('button').map((b) => b.querySelector('.item-name')?.textContent)

test('„Pozostałe (N)” is the last chip, shows items without tags, and a second tap clears it', async () => {
  const { user, tags } = await setupWithUntagged()
  const chips = within(tags()).getAllByRole('button')
  expect(chips.at(-1)).toHaveTextContent('Pozostałe (2)')
  await user.click(within(tags()).getByRole('button', { name: 'Pozostałe (2)' }))
  expect(names()).toEqual(['Maść', 'Plaster'])
  await user.click(within(tags()).getByRole('button', { name: 'Pozostałe (2)' }))
  expect(names()).toEqual(['Wapno', 'Maść', 'Plaster'])
})

test('picking a tag after „Pozostałe” switches the filter, and search combines with it', async () => {
  const { user, tags } = await setupWithUntagged()
  await user.click(within(tags()).getByRole('button', { name: 'Pozostałe (2)' }))
  await user.type(screen.getByLabelText('Szukaj'), 'pla')
  expect(names()).toEqual(['Plaster'])
  await user.clear(screen.getByLabelText('Szukaj'))
  await user.click(within(tags()).getByRole('button', { name: 'alergia' }))
  expect(names()).toEqual(['Wapno'])
  expect(within(tags()).getByRole('button', { name: 'Pozostałe (2)' })).toHaveAttribute('aria-pressed', 'false')
})

test('when every item gets a tag the chip disappears and the list is whole again', async () => {
  const { user, tags } = await setupWithUntagged()
  for (const n of ['Maść', 'Plaster']) {
    await user.click(within(tags()).getByRole('button', { name: /^Pozostałe/ }))
    if (!names().includes(n)) await user.click(within(tags()).getByRole('button', { name: /^Pozostałe/ }))
    await user.click(within(list()).getByRole('button', { name: new RegExp(n) }))
    await user.type(screen.getByLabelText('Nowy tag'), 'skóra{Enter}')
    await user.click(screen.getByRole('button', { name: 'Zapisz' }))
    await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  }
  expect(within(tags()).queryByRole('button', { name: /^Pozostałe/ })).toBeNull()
  expect(names()).toEqual(['Wapno', 'Maść', 'Plaster'])
})

test('no chip when no item has a tag', async () => {
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Maść', expiresOn: '2027-02-01', tags: [], note: null })
  render(<Main api={f.tata} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  expect(screen.queryByRole('button', { name: /^Pozostałe/ })).toBeNull()
})

test('a real tag named „pozostałe” is a separate chip', async () => {
  const { user, tags } = await setupWithUntagged([{ name: 'Bandaż', tags: ['pozostałe'] }])
  await user.click(within(tags()).getByRole('button', { name: 'pozostałe' }))
  expect(names()).toEqual(['Bandaż'])
  await user.click(within(tags()).getByRole('button', { name: 'Pozostałe (2)' }))
  expect(names()).toEqual(['Maść', 'Plaster'])
})

test('after the chip has gone, a new untagged item does not switch the filter back on by itself', async () => {
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Wapno', expiresOn: '2027-01-12', tags: ['alergia'], note: null })
  await f.mama.saveCabinetItem({ name: 'Maść', expiresOn: '2027-02-01', tags: [], note: null })
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} />)
  await user.click(await screen.findByRole('button', { name: 'Pozostałe (1)' }))
  await user.click(within(list()).getByRole('button', { name: /Maść/ }))
  await user.type(screen.getByLabelText('Nowy tag'), 'skóra{Enter}')
  await user.click(screen.getByRole('button', { name: 'Zapisz' }))
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  await f.mama.saveCabinetItem({ name: 'Plaster', expiresOn: '2027-03-01', tags: [], note: null })
  expect(await screen.findByRole('button', { name: 'Pozostałe (1)' })).toHaveAttribute('aria-pressed', 'false')
  expect(names()).toEqual(['Wapno', 'Maść', 'Plaster'])
})

async function setupSort() {
  localStorage.removeItem('leki.cabinetSort')
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Wapno', expiresOn: '2027-01-12', tags: ['alergia'], note: 'po jedzeniu' })
  await f.mama.saveCabinetItem({ name: 'Żel', expiresOn: '2027-05-01', tags: ['skóra'], note: null })
  await f.mama.saveCabinetItem({ name: 'Maść', expiresOn: '2026-12-30', tags: [], note: null })
  await f.mama.saveCabinetItem({ name: 'Nurofen', expiresOn: '2027-03-01', tags: ['gorączka', 'ból'], note: null })
  const items = (await f.mama.loadAll()).cabinetItems
  const nurofen = items.find((i) => i.name === 'Nurofen')!
  await f.mama.givePrn({ childId: f.zosia.id, medicationId: null, cabinetItemId: nurofen.id, name: 'Nurofen', dose: '5 ml', givenAt: '2026-12-17T20:00:00.000Z' })
  const user = userEvent.setup()
  const view = render(<Main api={f.tata} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  return { ...f, user, view, sort: () => screen.getByRole('combobox', { name: 'Sortuj' }) as HTMLSelectElement }
}

test('sort chips change the order; „Ważność” is the default', async () => {
  const { user, sort } = await setupSort()
  expect(sort().selectedOptions[0]).toHaveTextContent('Ważność')
  expect(names()).toEqual(['Maść', 'Wapno', 'Nurofen', 'Żel'])
  await user.selectOptions(sort(), 'A–Z')
  expect(names()).toEqual(['Maść', 'Nurofen', 'Wapno', 'Żel'])
  await user.selectOptions(sort(), 'Przeznaczenie')
  expect(names()).toEqual(['Wapno', 'Nurofen', 'Żel', 'Maść']) // alergia, ból (Nurofen's first tag), skóra, untagged
  await user.selectOptions(sort(), 'Ostatnio używane')
  expect(names()[0]).toBe('Nurofen')
  expect(within(list()).getByText(/użyty 17\.12/)).toBeInTheDocument()
})

test('the chosen sort is remembered on this phone', async () => {
  const { user, sort, view, tata, now } = await setupSort()
  await user.selectOptions(sort(), 'A–Z')
  view.unmount()
  render(<Main api={tata} now={now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  expect((screen.getByRole('combobox', { name: 'Sortuj' }) as HTMLSelectElement).selectedOptions[0]).toHaveTextContent('A–Z')
})

test('an unknown stored sort falls back to „Ważność”', async () => {
  localStorage.setItem('leki.cabinetSort', 'nonsense')
  const f = await twoParents()
  await f.mama.saveCabinetItem({ name: 'Wapno', expiresOn: '2027-01-12', tags: ['alergia'], note: null })
  render(<Main api={f.tata} now={f.now} />)
  await screen.findByRole('button', { name: '+ Dodaj do apteczki' })
  expect((screen.getByRole('combobox', { name: 'Sortuj' }) as HTMLSelectElement).selectedOptions[0]).toHaveTextContent('Ważność')
})

test('a row is one line of name and date with tags below; the note is not shown', async () => {
  await setupSort()
  const row = within(list()).getByRole('button', { name: /Wapno/ })
  expect(within(row).getByText('do 12.01.2027')).toBeInTheDocument()
  expect(within(row).getByText('alergia')).toBeInTheDocument()
  expect(within(row).queryByText('po jedzeniu')).toBeNull()
})

test('tag filters sit below the results list', async () => {
  await setupWithUntagged()
  const tags = screen.getByRole('group', { name: 'Tagi' })
  expect(list().compareDocumentPosition(tags) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(tags).toHaveClass('chips', 'small')
})
