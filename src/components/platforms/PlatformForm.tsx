import { useState, useEffect } from "react";
import type { Platform } from "@/types/database";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOwners } from "@/contexts/OwnersContext";
import {
  OWNERS_COPY,
  OWNER_UNASSIGNED_VALUE,
  PLATFORM_OWNER_COPY,
} from "@/lib/constants/owners";
import {
  countryName,
  PLATFORM_COUNTRIES,
  PLATFORM_KINDS,
  RULES_COPY,
  type PlatformKind,
} from "@/lib/constants/rules";

/** Select value standing for null (Select values can't be null). */
const NOT_SET = "none";

const PRESET_NAMES = [
  "IBKR",
  "Midas",
  "Paribu",
  "OKX",
  "Ziraat",
  "Garanti",
  "Fiziksel Altin",
];

const PRESET_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#64748b",
];

interface PlatformFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform?: Platform | null;
  onSubmit: (data: {
    name: string;
    color: string;
    owner_id?: string | null;
    display_name?: string | null;
    kind: PlatformKind | null;
    country: string | null;
  }) => Promise<void>;
}

export function PlatformForm({
  open,
  onOpenChange,
  platform,
  onSubmit,
}: PlatformFormProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const { owners } = useOwners();
  const [ownerId, setOwnerId] = useState(OWNER_UNASSIGNED_VALUE);
  const [displayName, setDisplayName] = useState("");
  const [kind, setKind] = useState<PlatformKind | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = !!platform;

  useEffect(() => {
    if (open) {
      setName(platform?.name ?? "");
      setColor(platform?.color ?? PRESET_COLORS[0]);
      setOwnerId(platform?.owner_id ?? OWNER_UNASSIGNED_VALUE);
      setDisplayName(platform?.display_name ?? "");
      setKind(platform?.kind ?? null);
      setCountry(platform?.country ?? null);
      setError(null);
    }
  }, [open, platform]);

  const hasOwners = owners.length > 0;
  const selectedOwner = owners.find((o) => o.id === ownerId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Platform name is required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: trimmed,
        color,
        kind,
        // Nothing at home depends on a country's institutions.
        country: kind === "home" ? null : country,
        // Owner fields exist in the form only once owners do; without
        // them nothing new is sent (single-portfolio users unchanged).
        ...(hasOwners && {
          owner_id: ownerId === OWNER_UNASSIGNED_VALUE ? null : ownerId,
          display_name: displayName.trim() || null,
        }),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save platform");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Platform" : "Add Platform"}
          </DialogTitle>
          <DialogDescription>
            {hasOwners
              ? isEditing
                ? PLATFORM_OWNER_COPY.editDescription
                : PLATFORM_OWNER_COPY.createDescription
              : isEditing
                ? "Update the platform name or color."
                : "Create a new platform to organize your assets."}
          </DialogDescription>
        </DialogHeader>

        {/* `contents` keeps the form out of the sheet's flex column, so the
            body scrolls between a fixed header and a pinned footer. */}
        <form onSubmit={handleSubmit} className="contents">
          <DialogBody className="grid gap-4 py-1">
            <div className="grid gap-2">
              <Label htmlFor="platform-name">Name</Label>
              <Input
                id="platform-name"
                placeholder="Platform name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              {!isEditing && (
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_NAMES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setName(preset)}
                      className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {hasOwners && (
              <>
                <div className="grid gap-2">
                  <Label>{OWNERS_COPY.platformOwner}</Label>
                  <Select
                    value={ownerId}
                    onValueChange={(v) => setOwnerId(v as string)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {selectedOwner?.name ?? OWNERS_COPY.platformUnassigned}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={OWNER_UNASSIGNED_VALUE}>
                        {OWNERS_COPY.platformUnassigned}
                      </SelectItem>
                      {owners.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="platform-display-name">
                    {OWNERS_COPY.platformDisplayName}
                  </Label>
                  <Input
                    id="platform-display-name"
                    placeholder={OWNERS_COPY.platformDisplayNamePlaceholder}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    aria-describedby="platform-display-name-hint"
                  />
                  <p
                    id="platform-display-name-hint"
                    className="text-xs text-muted-foreground"
                  >
                    {PLATFORM_OWNER_COPY.displayNameHint}
                  </p>
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="grid min-w-0 gap-2">
                <Label>{RULES_COPY.platformKind}</Label>
                <Select
                  value={kind ?? NOT_SET}
                  onValueChange={(v) =>
                    setKind(v === NOT_SET ? null : (v as PlatformKind))
                  }
                >
                  <SelectTrigger className="w-full" aria-label={RULES_COPY.platformKind}>
                    <SelectValue>
                      {PLATFORM_KINDS.find((k) => k.value === kind)?.label ?? RULES_COPY.notSet}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NOT_SET}>{RULES_COPY.notSet}</SelectItem>
                    {PLATFORM_KINDS.map((k) => (
                      <SelectItem key={k.value} value={k.value}>
                        {k.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {kind !== "home" && (
                <div className="grid min-w-0 gap-2">
                  <Label>{RULES_COPY.platformCountry}</Label>
                  <Select
                    value={country ?? NOT_SET}
                    onValueChange={(v) => setCountry(v === NOT_SET ? null : (v as string))}
                  >
                    <SelectTrigger className="w-full" aria-label={RULES_COPY.platformCountry}>
                      <SelectValue>
                        {country ? countryName(country) : RULES_COPY.notSet}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NOT_SET}>{RULES_COPY.notSet}</SelectItem>
                      {PLATFORM_COUNTRIES.map((code) => (
                        <SelectItem key={code} value={code}>
                          {countryName(code)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="grid gap-2">
              <Label>Color</Label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="size-7 rounded-full border-2 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c,
                      borderColor: color === c ? "white" : "transparent",
                      boxShadow:
                        color === c
                          ? `0 0 0 2px ${c}`
                          : "none",
                    }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
          </DialogBody>
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Add Platform"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
