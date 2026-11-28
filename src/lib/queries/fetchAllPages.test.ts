import { describe, expect, it } from "vitest"
import { fetchAllPages, type PageableQuery, type PageResult } from "./fetchAllPages"

// Fake PostgREST builder over an in-memory table: records the order columns
// and serves `.range(from, to)` (inclusive) like the API, capped at pageSize.
function fakeTable(rows: number[], failOnFrom?: number) {
  const calls: { orders: string[]; from: number; to: number }[] = []
  const build = (): PageableQuery<number> => {
    const orders: string[] = []
    const q: PageableQuery<number> = {
      order(column) {
        orders.push(column)
        return q
      },
      range(from, to) {
        calls.push({ orders: [...orders], from, to })
        const result: PageResult<number> =
          from === failOnFrom
            ? { data: null, error: new Error("boom") }
            : { data: rows.slice(from, to + 1), error: null }
        return Promise.resolve(result)
      },
    }
    return q
  }
  return { build, calls }
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)

describe("fetchAllPages", () => {
  it("reads every page in order and appends the id tiebreaker", async () => {
    const { build, calls } = fakeTable(range(7))
    expect(await fetchAllPages(build, { pageSize: 3 })).toEqual(range(7))
    expect(calls.map((c) => [c.from, c.to])).toEqual([[0, 2], [3, 5], [6, 8]])
    expect(calls.every((c) => c.orders.join() === "id")).toBe(true)
  })

  it("handles a result that is an exact multiple of the page size", async () => {
    const { build, calls } = fakeTable(range(6))
    expect(await fetchAllPages(build, { pageSize: 3 })).toEqual(range(6))
    // The third request comes back empty and ends the loop.
    expect(calls).toHaveLength(3)
  })

  it("returns an empty list for an empty result", async () => {
    const { build, calls } = fakeTable([])
    expect(await fetchAllPages(build)).toEqual([])
    expect(calls).toEqual([{ orders: ["id"], from: 0, to: 999 }])
  })

  it("throws when a later page fails instead of returning a partial list", async () => {
    const { build } = fakeTable(range(7), 3)
    await expect(fetchAllPages(build, { pageSize: 3 })).rejects.toThrow("boom")
  })

  it("uses the given unique columns for tables without an id", async () => {
    const { build, calls } = fakeTable(range(2))
    await fetchAllPages(build, { unique: ["date", "source"] })
    expect(calls[0].orders).toEqual(["date", "source"])
  })
})
