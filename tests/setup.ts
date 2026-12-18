import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Domain logic must never depend on the host machine's time zone.
process.env.TZ = 'UTC'

afterEach(() => cleanup())
afterEach(() => { if (typeof localStorage !== "undefined") localStorage.clear() })
