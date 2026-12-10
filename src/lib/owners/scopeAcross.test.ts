import { describe, it, expect } from "vitest"
import { HANE_VIEW } from "@/lib/constants/owners"
import { pickerPlatforms, platformLabelAcrossOwners } from "@/lib/owners"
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
const loose = platform("p4", "Broker Z")

describe("platformLabelAcrossOwners", () => {
  it("in the owner's own view: the plain name", () => {
    expect(platformLabelAcrossOwners(xA, "oa", two)).toBe("Exchange X")
  })
  it("another owner's platform keeps the household marker", () => {
    // A transfer from A's Exchange X to B's reads "Exchange X → Exchange X · B".
    expect(platformLabelAcrossOwners(xB, "oa", two)).toBe("Exchange X · B")
  })
  it("an unassigned platform outside the view keeps its name", () => {
    expect(platformLabelAcrossOwners(loose, "oa", two)).toBe("Broker Z")
  })
  it("household view: the household label", () => {
    expect(platformLabelAcrossOwners(xB, HANE_VIEW, two)).toBe("Exchange X · B")
  })
  it("fewer than two owners: the name", () => {
    expect(platformLabelAcrossOwners(xB, HANE_VIEW, [A])).toBe("Exchange X B")
  })
})

describe("pickerPlatforms", () => {
  const raw = [xA, xB, loose]
  const scoped = [xA]
  it("same scoped array when every selection is in scope", () => {
    expect(pickerPlatforms(scoped, raw, ["p1", null, undefined, ""])).toBe(scoped)
  })
  it("keeps an already-selected platform outside the view, in raw order", () => {
    expect(pickerPlatforms(scoped, raw, ["p2"]).map((p) => p.id)).toEqual(["p1", "p2"])
  })
})
