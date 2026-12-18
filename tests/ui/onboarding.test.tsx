import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { createFakeBackend, FAKE_CODE } from '../../src/data/fakeApi.ts'

async function logIn(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(await screen.findByLabelText('Adres e-mail'), email)
  await user.click(screen.getByRole('button', { name: 'Wyślij kod' }))
  await user.type(await screen.findByLabelText('Kod z e-maila'), 'wrong1')
  await user.click(screen.getByRole('button', { name: 'Zaloguj' }))
  expect(await screen.findByText('Nieprawidłowy kod. Spróbuj ponownie.')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Kod z e-maila'))
  await user.type(screen.getByLabelText('Kod z e-maila'), FAKE_CODE)
  await user.click(screen.getByRole('button', { name: 'Zaloguj' }))
}

test('first parent creates the family, second parent joins with the code', async () => {
  const backend = createFakeBackend()
  const user = userEvent.setup()
  const mama = backend.client()
  const first = render(<App api={mama} />)
  await logIn(user, 'mama@example.com')
  await user.type(await screen.findByLabelText('Jak mają Cię widzieć inni? (np. Mama)'), 'Mama')
  await user.click(screen.getByRole('button', { name: 'Załóż rodzinę' }))
  await user.type(await screen.findByLabelText('Imię dziecka'), 'Zosia')
  await user.click(screen.getByRole('button', { name: 'Dodaj dziecko' }))
  expect(await screen.findByText('Zosia')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Dalej' }))
  const codeText = await screen.findByText(/Kod dla drugiego rodzica: \d{6}/)
  const code = codeText.textContent!.match(/\d{6}/)![0]
  expect(codeText.textContent).toContain('(ważny 24 h)')
  first.unmount()

  const tata = backend.client()
  render(<App api={tata} />)
  await logIn(user, 'tata@example.com')
  await user.type(await screen.findByLabelText('Jak mają Cię widzieć inni? (np. Mama)'), 'Tata')
  await user.click(screen.getByRole('button', { name: 'Mam kod zaproszenia' }))
  await user.type(await screen.findByLabelText('Kod zaproszenia'), '000000')
  await user.click(screen.getByRole('button', { name: 'Dołącz' }))
  expect(await screen.findByText('Kod jest nieprawidłowy albo wygasł.')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Kod zaproszenia'))
  await user.type(screen.getByLabelText('Kod zaproszenia'), code)
  await user.click(screen.getByRole('button', { name: 'Dołącz' }))
  expect(await screen.findByRole('navigation')).toBeInTheDocument()

  const [a, b] = await Promise.all([mama.loadAll(), tata.loadAll()])
  expect(b.children).toEqual(a.children)
  expect(b.members.map((m) => m.displayName).sort()).toEqual(['Mama', 'Tata'])
})
