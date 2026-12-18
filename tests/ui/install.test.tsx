import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { createFakeBackend } from '../../src/data/fakeApi.ts'

const realUA = navigator.userAgent
const setUA = (ua: string) => Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
afterEach(() => setUA(realUA))

test('on iPhone in a browser tab the install guide comes before login', async () => {
  setUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
  const backend = createFakeBackend()
  render(<App api={backend.client()} />)
  expect(await screen.findByText(/Do ekranu początkowego/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Adres e-mail')).not.toBeInTheDocument()
})

test('on Android the login screen is shown directly', async () => {
  setUA('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')
  render(<App api={createFakeBackend().client()} />)
  expect(await screen.findByLabelText('Adres e-mail')).toBeInTheDocument()
})
