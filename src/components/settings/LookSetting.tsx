import { Switch } from "@/components/ui/switch"
import { LOOK_COPY, setLook, useLook } from "@/lib/look"

/** Classic or new look on this device. The new one covers phones and tablets. */
export function LookSetting() {
  const look = useLook()
  return (
    <div className="space-y-1">
      <h2 className="text-sm font-medium">{LOOK_COPY.heading}</h2>
      <label className="flex min-h-11 max-w-md cursor-pointer items-center justify-between gap-4 text-sm">
        {LOOK_COPY.toggle}
        <Switch
          checked={look === "new"}
          onCheckedChange={(on) => setLook(on ? "new" : "classic")}
        />
      </label>
    </div>
  )
}
