import { createContext, useContext } from "react"

export interface AddRequest {
  assetId?: string
  side?: "buy" | "sell"
}

/** Opens the new look's Add sheet from any screen. */
export const AddSheetContext = createContext<(request?: AddRequest) => void>(() => {})

export const useAddSheet = () => useContext(AddSheetContext)
