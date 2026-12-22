import type { ReactNode } from "react"
import { TopBar } from "@/next/components/TopBar"

/** A page that has no new version yet, inside the new shell. */
export default function ClassicPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <TopBar title={title} back="/more" />
      <div className="p-4 md:p-6">{children}</div>
    </>
  )
}
