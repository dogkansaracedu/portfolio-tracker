import { describe, it, expect } from "vitest"
import { HANE_VIEW } from "@/lib/constants/owners"
import {
  filterByPlatformIds,
  ownerOfPlatform,
  platformLabel,
  platformsInScope,
  resolveOwnerView,
} from "@/lib/owners"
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
): Platform => ({
  id,
  user_id: "u",
  name,
  color: "#000",
  owner_id,
  display_name,
  created_at: "2026-01-01",
})

const A = owner("oa", "A")
const B = owner("ob", "B")
const two = [A, B]

const xA = platform("p1", "Exchange X A", "oa", "Exchange X")
const xB = platform("p2", "Exchange X B", "ob", "Exchange X")
const bankA = platform("p3", "Bank Y", "oa") // no display name
const loose = platform("p4", "Broker Z") // unassigned
const all = [xA, xB, bankA, loose]

describe("resolveOwnerView", () => {
  it("defaults to the household view", () => {
    expect(resolveOwnerView(null, two)).toBe(HANE_VIEW)
    expect(resolveOwnerView(HANE_VIEW, two)).toBe(HANE_VIEW)
  })
  it("keeps a stored owner that exists", () => {
    expect(resolveOwnerView("ob", two)).toBe("ob")
  })
  it("falls back to the household view when the stored owner is gone", () => {
    expect(resolveOwnerView("deleted", two)).toBe(HANE_VIEW)
  })
  it("has no owner views below two owners", () => {
    expect(resolveOwnerView("oa", [A])).toBe(HANE_VIEW)
    expect(resolveOwnerView("oa", [])).toBe(HANE_VIEW)
  })
})

describe("platformLabel", () => {
  it("household view: plain name + owner marker", () => {
    expect(platformLabel(xA, HANE_VIEW, two)).toBe("Exchange X · A")
    expect(platformLabel(xB, HANE_VIEW, two)).toBe("Exchange X · B")
    expect(platformLabel(bankA, HANE_VIEW, two)).toBe("Bank Y · A")
  })
  it("household view: an unassigned platform keeps its name", () => {
    expect(platformLabel(loose, HANE_VIEW, two)).toBe("Broker Z")
  })
  it("owner view: the plain institution name", () => {
    expect(platformLabel(xA, "oa", two)).toBe("Exchange X")
    expect(platformLabel(bankA, "oa", two)).toBe("Bank Y")
  })
  it("fewer than two owners: the name, display name ignored", () => {
    expect(platformLabel(xA, HANE_VIEW, [A])).toBe("Exchange X A")
    expect(platformLabel(xA, HANE_VIEW, [])).toBe("Exchange X A")
  })
  it("an owner id that no longer exists counts as unassigned", () => {
    const orphan = platform("p5", "Exchange Q", "gone", "Q")
    expect(ownerOfPlatform(orphan, two)).toBeNull()
    expect(platformLabel(orphan, HANE_VIEW, two)).toBe("Exchange Q")
  })
  it("tolerates rows read before the owners columns existed", () => {
    const legacy = { id: "p9", name: "Old" }
    expect(platformLabel(legacy, HANE_VIEW, two)).toBe("Old")
  })
})

describe("platformsInScope / filterByPlatformIds", () => {
  it("household view returns the same array", () => {
    expect(platformsInScope(all, HANE_VIEW, two)).toBe(all)
  })
  it("fewer than two owners returns the same array, whatever the view", () => {
    expect(platformsInScope(all, "oa", [A])).toBe(all)
  })
  it("owner view keeps only the owner's platforms (unassigned excluded)", () => {
    expect(platformsInScope(all, "oa", two).map((p) => p.id)).toEqual(["p1", "p3"])
    expect(platformsInScope(all, "ob", two).map((p) => p.id)).toEqual(["p2"])
  })
  it("filters rows by platform id", () => {
    const rows = [
      { id: 1, platform_id: "p1" },
      { id: 2, platform_id: "p2" },
      { id: 3, platform_id: "p3" },
    ]
    expect(filterByPlatformIds(rows, new Set(["p1", "p3"])).map((r) => r.id)).toEqual([1, 3])
  })
})
