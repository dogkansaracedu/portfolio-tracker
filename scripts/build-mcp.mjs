// Bundles the app code the `mcp` edge function uses (src/lib/mcp/index.ts) into
// supabase/functions/mcp/_generated/. The file is committed, because Supabase
// deploys from the repository. Its first line is a hash of the sources, which
// src/lib/mcp/bundle.test.ts compares. Needs Deno 2.9+.
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { BUNDLE, ENTRY, HASH_PREFIX, sourcesHash } from "../src/lib/mcp/bundleHash.ts"

execFileSync(
  "deno",
  ["bundle", "-c", "src/lib/mcp/bundle.deno.json", "--no-lock", "--platform", "deno", "-o", BUNDLE, ENTRY],
  { stdio: "inherit" },
)
// A package's comment names this machine's cache folder.
const code = readFileSync(BUNDLE, "utf8").replace(/^\/\/ \S*\/npm\/registry\.npmjs\.org\//gm, "// npm:")
writeFileSync(BUNDLE, `${HASH_PREFIX}${sourcesHash(code)}\n${code}`)
