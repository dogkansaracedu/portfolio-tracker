import { describe, expect, it } from "vitest"
import { claimReload } from "@/lib/staleChunk"

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  }
}

describe("claimReload", () => {
  it("allows one reload per build", () => {
    const storage = memoryStorage()
    expect(claimReload(storage, "a")).toBe(true)
    expect(claimReload(storage, "a")).toBe(false)
    expect(claimReload(storage, "b")).toBe(true)
    expect(claimReload(storage, "a")).toBe(false)
  })

  it("never reloads without storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("denied")
      },
      setItem: () => {},
    }
    expect(claimReload(blocked, "a")).toBe(false)
  })
})
