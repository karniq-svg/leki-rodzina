import { expect, test } from 'vitest'
import { createDemoApi } from '../../src/data/demo.ts'

test('demo data has two parents, two children, scheduled and as-needed medicines and an expired cabinet item', async () => {
  const now = new Date('2026-12-18T13:30:00Z')
  const api = await createDemoApi(() => now)
  const snap = await api.loadAll()
  expect(snap.members.map((m) => m.displayName).sort()).toEqual(['Mama', 'Tata'])
  expect(snap.children.map((c) => c.name)).toEqual(['Zosia', 'Staś'])
  expect(snap.medications.some((m) => m.isPrn)).toBe(true)
  expect(snap.events.length).toBeGreaterThan(5)
  expect(snap.prnDoses.length).toBeGreaterThan(0)
  expect(snap.cabinetItems.some((i) => i.expiresOn <= '2026-12-18')).toBe(true)
})
