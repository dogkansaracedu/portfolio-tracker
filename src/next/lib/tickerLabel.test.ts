import { expect, it } from "vitest"
import { tickerLabel } from "./tickerLabel"

it("shows tickers as people say them", () => {
  expect(["ASELS.IS", "XAU_GRAM", "BRK-B", "BTC"].map(tickerLabel)).toEqual(["ASELS", "Gold", "BRK-B", "BTC"])
})
