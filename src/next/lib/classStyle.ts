import type { AssetClass } from "@/lib/assetClass"

/** How each class is named and coloured on every screen. */
export const CLASS_STYLE: Record<AssetClass, { name: string; color: string }> = {
  stock: { name: "Stocks", color: "var(--nx-stock)" },
  cash: { name: "Cash", color: "var(--nx-cash)" },
  gold: { name: "Gold", color: "var(--nx-gold)" },
  crypto: { name: "Crypto", color: "var(--nx-crypto)" },
  other: { name: "Other", color: "var(--nx-mut)" },
}
