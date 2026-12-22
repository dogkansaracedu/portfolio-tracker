import { expect, it } from "vitest"
import { formatQuantity } from "./formatQuantity"

it("writes a quantity as short as it can without losing it", () => {
  expect(formatQuantity(317, "stock_us", "en-US")).toBe("317")
  expect(formatQuantity(4.9056, "stock_us", "en-US")).toBe("4.91")
  expect(formatQuantity(0.00436633, "crypto", "en-US")).toBe("0.004366")
  expect(formatQuantity(1.23456, "crypto", "en-US")).toBe("1.2346")
  expect(formatQuantity(48414.66, "fiat", "en-US")).toBe("48,415")
  expect(formatQuantity(48414.66, "stock_us", "tr-TR")).toBe("48.414,66")
  expect(formatQuantity(0, "gold", "en-US")).toBe("0")
})
