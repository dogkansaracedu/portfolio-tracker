import { expect, it } from "vitest"
import { formatQuantity } from "./formatQuantity"

it("writes a quantity as short as it can without losing it", () => {
  expect(formatQuantity(317, "stock_us")).toBe("317")
  expect(formatQuantity(4.9056, "stock_us")).toBe("4.91")
  expect(formatQuantity(0.00436633, "crypto")).toBe("0.004366")
  expect(formatQuantity(1.23456, "crypto")).toBe("1.2346")
  expect(formatQuantity(48414.66, "fiat")).toBe("48,415")
  expect(formatQuantity(0, "gold")).toBe("0")
})
