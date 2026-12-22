import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

export const ENTRY = "src/lib/mcp/index.ts"
export const BUNDLE = "supabase/functions/mcp/_generated/app-lib.js"
export const HASH_PREFIX = "// sources: "

/** A hash of the source files a bundle names in its comments, and the entry. */
export function sourcesHash(bundle: string): string {
  const files = [ENTRY, ...[...bundle.matchAll(/^\/\/ (src\/\S+)$/gm)].map((m) => m[1])]
  const hash = createHash("sha256")
  for (const file of [...new Set(files)].sort()) hash.update(file).update(readFileSync(file))
  return hash.digest("hex")
}
