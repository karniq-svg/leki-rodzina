type Page<T> = { data: T[] | null; error: { message: string } | null }

/**
 * Reads a query page by page (PostgREST returns at most `max_rows`, 1000 by default, per request).
 * The query must have a stable order, or rows can be skipped or repeated between pages.
 */
export async function fetchAllRows<T>(page: (from: number, to: number) => PromiseLike<Page<T>>, size = 1000): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < size) return out
  }
}
