import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Main } from '../../src/screens/Main.tsx'
import { twoParents } from './fixtures.ts'
import { stubPush, unstubPush } from './pushStubs.ts'

beforeEach(() => { window.location.hash = '#/ustawienia' })
afterEach(unstubPush)

async function setup() {
  const f = await twoParents()
  const onSignedOut = vi.fn()
  const user = userEvent.setup()
  render(<Main api={f.tata} now={f.now} onSignedOut={onSignedOut} />)
  await screen.findByRole('heading', { name: 'Ustawienia' })
  return { ...f, user, onSignedOut }
}

test('a blocked permission is explained', async () => {
  stubPush({ permission: 'denied' })
  await setup()
  expect(await screen.findByText('Powiadomienia na tym telefonie: zablokowane – włącz je w ustawieniach telefonu')).toBeInTheDocument()
})

test('a phone without push support is told to add the app to the home screen', async () => {
  await setup()
  expect(await screen.findByText('Ten telefon nie obsługuje powiadomień – dodaj aplikację do ekranu początkowego')).toBeInTheDocument()
})

test('"Włącz powiadomienia" turns them on', async () => {
  stubPush({ permission: 'default', grantOnRequest: 'granted' })
  const { user, backend } = await setup()
  expect(await screen.findByText('Powiadomienia na tym telefonie: wyłączone')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Włącz powiadomienia' }))
  expect(await screen.findByText('Powiadomienia na tym telefonie: włączone')).toBeInTheDocument()
  expect(backend.store.subscriptions).toHaveLength(1)
})

test('a test notification reports how many phones it reached', async () => {
  const { user, tata } = await setup()
  await tata.savePushSubscription({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } })
  await user.click(screen.getByRole('button', { name: 'Wyślij próbne powiadomienie' }))
  expect(await screen.findByText('Wysłano na 1 urządzenie(a)')).toBeInTheDocument()
})

test('an invite code has 6 digits', async () => {
  const { user } = await setup()
  await user.click(screen.getByRole('button', { name: 'Utwórz kod zaproszenia' }))
  expect(await screen.findByText(/Kod zaproszenia: \d{6} \(ważny do \d{2}:\d{2} \d{2}\.\d{2}\.\d{4}\)/)).toBeInTheDocument()
})

test('members are listed; another member can be removed after confirmation', async () => {
  const { user, mama } = await setup()
  const family = screen.getByRole('region', { name: 'Rodzina' })
  expect(within(family).getByText('Tata (Ty)')).toBeInTheDocument()
  expect(within(family).getAllByRole('button', { name: /^Usuń/ })).toHaveLength(1)
  await user.click(within(family).getByRole('button', { name: 'Usuń Mama' }))
  await user.click(within(family).getByRole('button', { name: 'Tak, usuń' }))
  expect(await within(family).findByText('Tata (Ty)')).toBeInTheDocument()
  expect(within(family).queryByText('Mama')).not.toBeInTheDocument()
  expect(await mama.myMember()).toBeNull()
})

test('the display name can be changed and signing out leaves the app', async () => {
  const { user, mama, onSignedOut } = await setup()
  const me = screen.getByRole('region', { name: 'Ty' })
  await user.clear(within(me).getByLabelText('Twoje imię'))
  await user.type(within(me).getByLabelText('Twoje imię'), 'Tatuś')
  await user.click(within(me).getByRole('button', { name: 'Zapisz imię' }))
  expect((await mama.loadAll()).members.map((m) => m.displayName)).toContain('Tatuś')
  await user.click(within(me).getByRole('button', { name: 'Wyloguj' }))
  expect(onSignedOut).toHaveBeenCalledTimes(1)
})

test('children can be added from settings', async () => {
  const { user, mama } = await setup()
  const kids = screen.getByRole('region', { name: 'Domownicy' })
  await user.type(within(kids).getByLabelText('Imię'), 'Staś')
  await user.click(within(kids).getByRole('button', { name: 'Dodaj domownika' }))
  expect((await mama.loadAll()).children.map((c) => c.name)).toEqual(['Zosia', 'Staś'])
  expect(await within(kids).findByText('Staś')).toBeInTheDocument()
})

test('Today shows a banner while notifications are off and hides it when on', async () => {
  window.location.hash = '#/dzis'
  stubPush({ permission: 'default' })
  const f = await twoParents()
  const view = render(<Main api={f.tata} now={f.now} />)
  expect(await screen.findByText('Powiadomienia są wyłączone na tym telefonie. Włącz je w Ustawieniach.')).toBeInTheDocument()
  view.unmount()
  unstubPush()
  stubPush({ permission: 'granted', subscribed: true })
  render(<Main api={f.tata} now={f.now} />)
  await screen.findByText(/Dziś,/)
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByText(/Powiadomienia są wyłączone/)).not.toBeInTheDocument()
})

test('opening the app re-registers this phone for reminders, and Settings offers a refresh when they are on', async () => {
  stubPush({ permission: 'granted', subscribed: true })
  const { backend } = await setup()
  await waitFor(() => expect(backend.store.subscriptions).toHaveLength(1))
  expect(await screen.findByText('Powiadomienia na tym telefonie: włączone')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Odśwież powiadomienia' })).toBeEnabled()
})


test('notification preferences list every household member and three kinds, all on by default', async () => {
  await setup()
  const who = screen.getByRole('group', { name: 'Powiadamiaj mnie o lekach:' })
  expect(within(who).getByRole('checkbox', { name: 'Zosia' })).toBeChecked()
  const kinds = screen.getByRole('group', { name: 'Rodzaje powiadomień:' })
  for (const k of ['Pora dawki (i powtórki co 15 min)', 'Podane przez inne osoby', 'Apteczka – koniec ważności']) {
    expect(within(kinds).getByRole('checkbox', { name: k })).toBeChecked()
  }
})

test('unticking a household member saves it as muted and survives reload', async () => {
  const { user, backend } = await setup()
  await user.click(screen.getByRole('checkbox', { name: 'Zosia' }))
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Zosia' })).not.toBeChecked())
  const tata = backend.store.members.find((m) => m.displayName === 'Tata')!
  const zosia = backend.store.children.find((c) => c.name === 'Zosia')!
  expect(tata.prefs?.mutedChildIds).toEqual([zosia.id])
  const mama = backend.store.members.find((m) => m.displayName === 'Mama')!
  expect(mama.prefs?.mutedChildIds ?? []).toEqual([])
})

test('unticking a kind saves it', async () => {
  const { user, backend } = await setup()
  await user.click(screen.getByRole('checkbox', { name: 'Podane przez inne osoby' }))
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Podane przez inne osoby' })).not.toBeChecked())
  expect(backend.store.members.find((m) => m.displayName === 'Tata')!.prefs).toEqual({ mutedChildIds: [], due: true, given: false, expiry: true })
})

test('a failed save restores the checkbox and shows the error', async () => {
  const { user, tata } = await setup()
  vi.spyOn(tata, 'saveMyNotifyPrefs').mockRejectedValueOnce(new Error('offline'))
  await user.click(screen.getByRole('checkbox', { name: 'Apteczka – koniec ważności' }))
  expect(await screen.findByText('Nie udało się. Sprawdź połączenie i spróbuj ponownie.')).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Apteczka – koniec ważności' })).toBeChecked()
})

test('while a preference is saving the boxes are locked, so a failed save cannot leave a wrong tick', async () => {
  const { user, tata, backend } = await setup()
  let fail!: (e: Error) => void
  vi.spyOn(tata, 'saveMyNotifyPrefs').mockImplementationOnce(() => new Promise((_, rej) => { fail = rej }))
  await user.click(screen.getByRole('checkbox', { name: 'Zosia' }))
  expect(screen.getByRole('checkbox', { name: 'Podane przez inne osoby' })).toBeDisabled()
  await user.click(screen.getByRole('checkbox', { name: 'Podane przez inne osoby' }))
  fail(new Error('offline'))
  expect(await screen.findByText('Nie udało się. Sprawdź połączenie i spróbuj ponownie.')).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Zosia' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Podane przez inne osoby' })).toBeChecked()
  expect(backend.store.members.find((m) => m.displayName === 'Tata')!.prefs).toBeUndefined()
})

test('a saved preference stays shown as saved even if refreshing afterwards fails', async () => {
  const { user, tata, backend } = await setup()
  vi.spyOn(tata, 'loadAll').mockRejectedValue(new Error('offline'))
  await user.click(screen.getByRole('checkbox', { name: 'Apteczka – koniec ważności' }))
  await waitFor(() => expect(backend.store.members.find((m) => m.displayName === 'Tata')!.prefs?.expiry).toBe(false))
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.getByRole('checkbox', { name: 'Apteczka – koniec ważności' })).not.toBeChecked()
  expect(screen.queryByText('Nie udało się. Sprawdź połączenie i spróbuj ponownie.')).toBeNull()
})
