/** The one line an empty list shows. */
export function ListMessage({ children }: { children: string }) {
  return (
    <p role="status" className="px-5 pt-24 text-center text-(--nx-mut)">
      {children}
    </p>
  )
}

export const NO_RESULTS = "No results"
