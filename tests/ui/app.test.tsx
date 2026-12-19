import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { createFakeBackend } from '../../src/data/fakeApi.ts'

test('shows the app name in the header', async () => {
  render(<App api={createFakeBackend().client()} />)
  expect(await screen.findByText('Leki rodzinne')).toBeInTheDocument()
})
