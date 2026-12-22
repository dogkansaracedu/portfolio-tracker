import type * as PdfjsModule from "pdfjs-dist"
import { importWithoutReload } from "@/lib/staleChunk"

let cached: typeof PdfjsModule | null = null
let inflight: Promise<typeof PdfjsModule> | null = null

export async function loadPdfjs(): Promise<typeof PdfjsModule> {
  if (cached) return cached
  if (inflight) return inflight
  inflight = (async () => {
    // The import sheet may hold unsaved rows; its caller reports a failure.
    const [pdfjs, workerUrl] = await importWithoutReload(() =>
      Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ]),
    )
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default
    cached = pdfjs
    return pdfjs
  })()
  return inflight
}
