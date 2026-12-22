/** One holding: the (asset, platform) pair a balance is stored under. */
export interface HoldingLens {
  assetId: string
  platformId: string
}

/** The holdings whose balance the given transaction rows touch, each once.
 *  A row only ever moves its own asset on its own platform; the
 *  `related_asset_id` of a dividend/interest ("Paid by") is a label. */
export function balanceLenses(
  rows: { asset_id: string; platform_id: string }[],
): HoldingLens[] {
  const lenses = new Map<string, HoldingLens>()
  for (const r of rows) {
    lenses.set(`${r.asset_id}::${r.platform_id}`, {
      assetId: r.asset_id,
      platformId: r.platform_id,
    })
  }
  return [...lenses.values()]
}
