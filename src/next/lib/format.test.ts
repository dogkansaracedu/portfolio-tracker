import { describe, expect, it } from "vitest"
import { formatNative, formatPrice, formatReturn, formatShare } from "./format"

describe("new look number style", () => {
  it("drops cents from 100 up and keeps them below", () => {
    expect(formatNative(1234.56, "USD")).toBe("$1,235")
    expect(formatNative(1234.56, "TRY")).toBe("₺1.235")
    expect(formatNative(12.5, "USD")).toBe("$12.50")
    expect(formatNative(0, "USD")).toBe("$0")
  })
  it("signs gains and losses, never zero", () => {
    expect(formatNative(250, "USD", true)).toBe("+$250")
    expect(formatNative(-250, "USD", true)).toBe("−$250")
    expect(formatNative(-0.001, "USD", true)).toBe("$0")
    expect(formatReturn(1.24)).toBe("+1.2%")
    expect(formatReturn(-0.04)).toBe("0.0%")
  })
  it("writes small unit prices with four digits", () => {
    expect(formatPrice(0.1123, "USD")).toBe("$0.1123")
    expect(formatPrice(655, "USD")).toBe("$655.00")
  })
  it("never rounds a small share down to nothing", () => {
    expect(formatShare(0.4)).toBe("<1%")
    expect(formatShare(12.6)).toBe("13%")
    expect(formatShare(0)).toBe("0%")
  })
})
