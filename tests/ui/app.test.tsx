import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'

test('shows the app name in the header', () => {
  render(<App />)
  expect(screen.getByText('Leki dziecka')).toBeInTheDocument()
})
