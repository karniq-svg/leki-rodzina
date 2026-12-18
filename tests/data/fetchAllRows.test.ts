import { expect, test } from 'vitest'
import { fetchAllRows } from '../../src/data/fetchAllRows.ts'

const rows = Array.from({ length: 2500 }, (_, i) => ({ i }))

test('reads every page until a short page, so nothing is cut at the server row cap', async () => {
  const asked: Array<[number, number]> = []
  const all = await fetchAllRows(async (from, to) => {
    asked.push([from, to])
    return { data: rows.slice(from, to + 1), error: null }
  }, 1000)
  expect(all).toHaveLength(2500)
  expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
})

test('an exactly full last page needs one more (empty) request', async () => {
  let calls = 0
  const all = await fetchAllRows(async (from, to) => { calls++; return { data: rows.slice(0, 2000).slice(from, to + 1), error: null } }, 1000)
  expect(all).toHaveLength(2000)
  expect(calls).toBe(3)
})

test('an error stops and throws', async () => {
  await expect(fetchAllRows(async () => ({ data: null, error: { message: 'boom' } }), 1000)).rejects.toThrow('boom')
})
