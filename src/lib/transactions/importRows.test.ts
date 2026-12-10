import { describe, it, expect } from "vitest"
import {
  buildPlatformLookup,
  platformMatchError,
  resolvePlatform,
} from "@/lib/transactions/importRows"
import type { Owner, Platform } from "@/types/database"

const owner = (id: string, short: string): Owner => ({
  id,
  user_id: "u",
  name: `Owner ${short}`,
  short_label: short,
  sort_order: 0,
  created_at: "2026-01-01",
})
const platform = (
  id: string,
  name: string,
  owner_id: string | null = null,
  display_name: string | null = null,
): Platform => ({ id, user_id: "u", name, color: "#000", owner_id, display_name, created_at: "2026-01-01" })

const A = owner("oa", "A")
const B = owner("ob", "B")
const two = [A, B]
const xA = platform("p1", "Exchange X", "oa", "Exchange X") // name == display name
const xB = platform("p2", "Exchange X 2", "ob", "Exchange X")
const bankA = platform("p3", "Bank Y", "oa")
const yA = platform("p4", "Broker Z A", "oa", "Broker Z")
const yB = platform("p5", "Broker Z B", "ob", "Broker Z")
const solo = platform("p6", "Wallet W 1", "ob", "Wallet W")
const all = [xA, xB, bankA, yA, yB, solo]

describe("resolvePlatform", () => {
  it("resolves the unique name case-insensitively, before any label", () => {
    expect(resolvePlatform("exchange x", all, two)).toEqual({ id: "p1" })
    expect(resolvePlatform("BROKER Z B", all, two)).toEqual({ id: "p5" })
  })

  it("resolves household labels, tolerating case, spacing and a missing separator", () => {
    expect(resolvePlatform("Broker Z · A", all, two)).toEqual({ id: "p4" })
    expect(resolvePlatform("broker z·b", all, two)).toEqual({ id: "p5" })
    expect(resolvePlatform("  Broker   Z  B ", all, two)).toEqual({ id: "p5" })
    expect(resolvePlatform("Exchange X · B", all, two)).toEqual({ id: "p2" })
    expect(resolvePlatform("Bank Y · A", all, two)).toEqual({ id: "p3" })
  })

  it("a display name shared by two platforms is ambiguous, listing their labels", () => {
    const m = resolvePlatform("broker z", all, two)
    expect(m).toEqual({ id: null, candidates: ["Broker Z · A", "Broker Z · B"] })
    expect(platformMatchError("broker z", m)).toBe(
      'Platform "broker z" is ambiguous — which owner\'s? One of: "Broker Z · A", "Broker Z · B"',
    )
  })

  it("a display name only one platform has resolves", () => {
    expect(resolvePlatform("wallet w", all, two)).toEqual({ id: "p6" })
  })

  it("within one owner's platforms the plain name resolves", () => {
    expect(resolvePlatform("Broker Z", [xA, bankA, yA], two)).toEqual({ id: "p4" })
  })

  it("unknown → no candidates", () => {
    const m = resolvePlatform("Nowhere", all, two)
    expect(m).toEqual({ id: null, candidates: [] })
    expect(platformMatchError("Nowhere", m)).toBe('Unknown platform "Nowhere"')
  })

  it("two platforms producing the same label are ambiguous, never last-wins", () => {
    const dupA = platform("q1", "Acct 1", "oa", "Exchange Q")
    const dupA2 = platform("q2", "Acct 2", "oa", "Exchange Q")
    expect(resolvePlatform("Exchange Q · A", [dupA, dupA2], two).id).toBeNull()
  })

  it("fewer than two owners: names only, exactly as before", () => {
    expect(resolvePlatform("Broker Z A", all, [A])).toEqual({ id: "p4" })
    expect(resolvePlatform("Broker Z · A", all, [A]).id).toBeNull()
    expect(resolvePlatform("Wallet W", all, []).id).toBeNull()
  })
})

describe("buildPlatformLookup", () => {
  it("without owners: lowercased names only (unchanged)", () => {
    expect([...buildPlatformLookup(all).entries()]).toEqual(all.map((p) => [p.name.toLowerCase(), p.id]))
  })

  it("with owners: also unambiguous labels and display names; names are never overwritten", () => {
    const lookup = buildPlatformLookup(all, two)
    expect(lookup.get("broker z · a")).toBe("p4")
    expect(lookup.get("broker z b")).toBe("p5")
    expect(lookup.get("wallet w")).toBe("p6")
    expect(lookup.has("broker z")).toBe(false)
    expect(lookup.get("exchange x")).toBe("p1")
    expect(lookup.get("exchange x · b")).toBe("p2")
  })
})
