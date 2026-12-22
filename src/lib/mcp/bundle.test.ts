import { existsSync, readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { BUNDLE, HASH_PREFIX, sourcesHash } from "./bundleHash"

it("the committed bundle of the mcp function is up to date (npm run build:mcp)", () => {
  const [first, ...rest] = readFileSync(BUNDLE, "utf8").split("\n")
  const named = [...rest.join("\n").matchAll(/^\/\/ (src\/\S+)$/gm)].map((m) => m[1])
  expect(named.length).toBeGreaterThan(10)
  // A renamed source leaves its old name in the bundle.
  expect(named.filter((file) => !existsSync(file))).toEqual([])
  expect(first).toBe(HASH_PREFIX + sourcesHash(rest.join("\n")))
})
