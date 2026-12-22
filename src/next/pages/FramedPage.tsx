import type { ReactNode } from "react"
import { TopBar } from "@/next/components/TopBar"

/** A page that brings its own layout and only takes the top bar from here. */
export default function FramedPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      {/* A laptop has room for the page's own heading: no second one. */}
      <TopBar title={<span className="block truncate text-lg font-semibold lg:hidden">{title}</span>} back="/more" />
      <div className="p-4 md:p-6 lg:px-5 lg:pt-1">{children}</div>
    </>
  )
}
