import { useState, useEffect } from "react";
import type { Asset } from "@/types/database";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AssetIcon } from "@/components/common/AssetIcon";
import { derivePriceId } from "@/lib/priceId";
import {
  ASSET_CATEGORIES,
  ASSET_NAME_LABEL,
  PRICE_SOURCES,
  PRICE_SOURCE_LABEL,
} from "@/lib/constants/assets";
import {
  INDEX_LABELS,
  INDEX_OPTIONS,
  type IndexCode,
} from "@/lib/constants/indexes";
import { EXPOSURE_COPY } from "@/lib/constants/exposure";
import { ISSUER_MAX_LENGTH, RULES_COPY } from "@/lib/constants/rules";

/** Select value standing for "tracks no index" (Select values can't be null). */
const NO_INDEX = "none";

const TICKER_HINTS: Record<string, string> = {
  fiat: 'Display shorthand, e.g. "USD", "TRY", "EUR"',
  crypto: 'Display shorthand, e.g. "BTC", "ETH"',
  gold: 'Display shorthand, e.g. "XAU", "PAXG"',
  stock_us: 'Display shorthand, e.g. "AAPL", "MSFT"',
  stock_bist: 'Display shorthand, e.g. "THYAO", "ASELS"',
};

const PRICE_ID_HINT =
  "Provider id used to fetch price. Auto-filled for BIST/US stocks on Yahoo (THYAO → THYAO.IS); edit to override, or leave blank to use the ticker.";

const ICON_URL_HINT =
  "Leave blank to auto-resolve a logo from the ticker. Paste an image URL to override.";

interface AssetFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset?: Asset | null;
  onSubmit: (data: {
    category: string;
    ticker: string;
    price_id: string;
    icon_url: string | null;
    name: string;
    tags: string[];
    price_source: string;
    is_active: boolean;
    at_source_tax_rate: number | null;
    tracks_index: IndexCode | null;
    issuer: string | null;
  }) => Promise<void>;
}

export function AssetForm({
  open,
  onOpenChange,
  asset,
  onSubmit,
}: AssetFormProps) {
  const [category, setCategory] = useState("stock_us");
  const [ticker, setTicker] = useState("");
  const [priceId, setPriceId] = useState(asset?.price_id ?? "");
  const [iconUrl, setIconUrl] = useState(asset?.icon_url ?? "");
  const [displayName, setDisplayName] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [priceSource, setPriceSource] = useState("manual");
  // At-source withholding rate (e.g. 0.175 = 17.5%), only meaningful for `fund`
  // (PPF). Stored as a string for the input; parsed to number|null on submit.
  const [atSourceTaxRate, setAtSourceTaxRate] = useState(
    asset?.at_source_tax_rate != null ? String(asset.at_source_tax_rate) : "",
  );
  // The index an ETF tracks (Stock exposure look-through); only offered for
  // US stocks, saved as null for every other category.
  const [tracksIndex, setTracksIndex] = useState<IndexCode | null>(
    asset?.tracks_index ?? null,
  );
  const [issuer, setIssuer] = useState(asset?.issuer ?? "");
  // Whether the user has hand-edited Price ID. While false, Price ID
  // auto-derives from the ticker (see handlers below); once true we leave
  // their value alone.
  const [priceIdDirty, setPriceIdDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = !!asset;

  useEffect(() => {
    if (open) {
      const nextCategory = asset?.category ?? "stock_us";
      const nextTicker = asset?.ticker ?? "";
      const nextSource = asset?.price_source ?? "manual";
      const storedPriceId = asset?.price_id ?? "";
      const derived = derivePriceId(nextTicker, nextCategory, nextSource);
      setCategory(nextCategory);
      setTicker(nextTicker);
      // Show the stored symbol; if it was left blank (old fallback-to-ticker
      // rows) fall back to the derived value so the field isn't empty.
      setPriceId(storedPriceId || (derived ?? ""));
      setIconUrl(asset?.icon_url ?? "");
      setDisplayName(asset?.name ?? "");
      setTagsInput(asset?.tags?.join(", ") ?? "");
      setPriceSource(nextSource);
      setAtSourceTaxRate(
        asset?.at_source_tax_rate != null ? String(asset.at_source_tax_rate) : "",
      );
      setTracksIndex(asset?.tracks_index ?? null);
      setIssuer(asset?.issuer ?? "");
      // A stored price_id that already matches what we'd auto-derive stays
      // "clean" so it keeps syncing as the ticker changes; anything else
      // (custom symbol, crypto BTC-USD, etc.) is treated as a manual override.
      setPriceIdDirty(storedPriceId !== "" && storedPriceId !== derived);
      setError(null);
    }
  }, [open, asset]);

  // Re-derive Price ID from the ticker whenever the ticker, category, or
  // source changes — unless the user has taken over the field. A null derive
  // (non-Yahoo, or crypto/gold/fiat) clears the auto-filled value rather than
  // leaving a stale symbol behind.
  function syncPriceId(nextTicker: string, nextCategory: string, nextSource: string) {
    if (priceIdDirty) return;
    setPriceId(derivePriceId(nextTicker, nextCategory, nextSource) ?? "");
  }

  function handleTickerChange(value: string) {
    setTicker(value);
    syncPriceId(value, category, priceSource);
  }

  function handleCategoryChange(value: string) {
    setCategory(value);
    syncPriceId(ticker, value, priceSource);
  }

  function handlePriceSourceChange(value: string) {
    setPriceSource(value);
    syncPriceId(ticker, category, value);
  }

  function handlePriceIdChange(value: string) {
    setPriceId(value);
    setPriceIdDirty(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmedTicker = ticker.trim();
    if (!trimmedTicker) {
      setError("Ticker is required");
      return;
    }
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError(`${ASSET_NAME_LABEL} is required`);
      return;
    }

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    if (atSourceTaxRate.trim() !== "") {
      const r = Number(atSourceTaxRate);
      if (Number.isNaN(r) || r < 0 || r > 1) {
        setError("At-source tax rate must be a fraction between 0 and 1 (e.g. 0.175)");
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        category,
        ticker: trimmedTicker,
        price_id: priceId.trim() || trimmedTicker,
        icon_url: iconUrl.trim() || null,
        name: trimmedName,
        tags,
        price_source: priceSource,
        is_active: true,
        at_source_tax_rate:
          atSourceTaxRate.trim() === "" ? null : Number(atSourceTaxRate),
        tracks_index: category === "stock_us" ? tracksIndex : null,
        issuer: category === "fiat" ? null : issuer.trim() || null,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save asset");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Asset" : "Add Asset"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this asset's details."
              : "Create a new global asset to track in your portfolio."}
          </DialogDescription>
        </DialogHeader>

        {/* `contents` keeps the form out of the sheet's flex column, so the
            body scrolls between a fixed header and a pinned footer. */}
        <form onSubmit={handleSubmit} className="contents">
          <DialogBody className="grid gap-4 py-1">
            <div className="grid gap-2">
              <Label>Category</Label>
              <Select
                value={category}
                onValueChange={(val) => handleCategoryChange(val as string)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {ASSET_CATEGORIES.find((c) => c.value === category)?.label || "Select a category"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ASSET_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="asset-ticker">Ticker</Label>
              <Input
                id="asset-ticker"
                placeholder="e.g. BTC, AAPL, USD"
                value={ticker}
                onChange={(e) => handleTickerChange(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {TICKER_HINTS[category] ?? "Display shorthand for the asset."}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="asset-name">{ASSET_NAME_LABEL}</Label>
              <Input
                id="asset-name"
                placeholder="e.g. Bitcoin, Apple Inc., US Dollar"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="asset-icon-url">Icon</Label>
              <div className="flex items-center gap-3">
                <AssetIcon
                  asset={{ ticker: ticker || "?", category, icon_url: iconUrl }}
                  size="lg"
                />
                <Input
                  id="asset-icon-url"
                  className="flex-1"
                  placeholder="Auto-resolved from ticker"
                  value={iconUrl}
                  onChange={(e) => setIconUrl(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">{ICON_URL_HINT}</p>
            </div>

            <div className="grid gap-2">
              <Label>{PRICE_SOURCE_LABEL}</Label>
              <Select
                value={priceSource}
                onValueChange={(val) => handlePriceSourceChange(val as string)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {PRICE_SOURCES.find((s) => s.value === priceSource)?.label || "Select a source"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PRICE_SOURCES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="asset-price-id">Price ID</Label>
              <Input
                id="asset-price-id"
                placeholder="e.g. BTC-USD, bitcoin"
                value={priceId}
                onChange={(e) => handlePriceIdChange(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{PRICE_ID_HINT}</p>
            </div>

            {category === "fund" && (
              <div className="grid gap-2">
                <Label htmlFor="asset-tax-rate">At-source tax rate</Label>
                <Input
                  id="asset-tax-rate"
                  type="number"
                  step="0.001"
                  min="0"
                  max="1"
                  placeholder="e.g. 0.175"
                  value={atSourceTaxRate}
                  onChange={(e) => setAtSourceTaxRate(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Fraction withheld at source on gains (e.g. 0.175 = 17.5% for a
                  Turkish PPF). Gains show net of this. Leave blank for none.
                </p>
              </div>
            )}

            {category === "stock_us" && (
              <div className="grid gap-2">
                <Label>{EXPOSURE_COPY.trackingIndexLabel}</Label>
                <Select
                  value={tracksIndex ?? NO_INDEX}
                  onValueChange={(val) =>
                    setTracksIndex(val === NO_INDEX ? null : (val as IndexCode))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {tracksIndex ? INDEX_LABELS[tracksIndex] : EXPOSURE_COPY.trackingIndexNone}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_INDEX}>{EXPOSURE_COPY.trackingIndexNone}</SelectItem>
                    {INDEX_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {EXPOSURE_COPY.trackingIndexHint}
                </p>
              </div>
            )}

            {category !== "fiat" && (
              <div className="grid gap-2">
                <Label htmlFor="asset-issuer">{RULES_COPY.issuer}</Label>
                <Input
                  id="asset-issuer"
                  placeholder={RULES_COPY.issuerPlaceholder}
                  maxLength={ISSUER_MAX_LENGTH}
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">{RULES_COPY.issuerHint}</p>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="asset-tags">Tags</Label>
              <Input
                id="asset-tags"
                placeholder='e.g. "crypto, usd" or "fiat, try"'
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Comma-separated. Used for cross-cutting queries (e.g. "usd" groups USD + USDT + USDC).
              </p>
            </div>
          </DialogBody>
          {error && <p className="pt-2 text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Add Asset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
