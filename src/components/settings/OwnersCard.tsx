import { useState } from "react"
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"

import { useOwners } from "@/contexts/OwnersContext"
import { OWNERS_COPY, OWNER_SHORT_LABEL_MAX } from "@/lib/constants/owners"
import type { Owner } from "@/types/database"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback

interface OwnerFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  owner: Owner | null
}

function OwnerForm({ open, onOpenChange, owner }: OwnerFormProps) {
  const { owners, addOwner, editOwner } = useOwners()
  const [name, setName] = useState("")
  const [shortLabel, setShortLabel] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [seenKey, setSeenKey] = useState<string | null>(null)

  // Reset the fields each time the dialog opens (state derived during render).
  const key = open ? (owner?.id ?? "new") : null
  if (key !== seenKey) {
    setSeenKey(key)
    if (key) {
      setName(owner?.name ?? "")
      setShortLabel(owner?.short_label ?? "")
      setError(null)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    const trimmedLabel = shortLabel.trim()
    if (!trimmedName) return setError(OWNERS_COPY.nameRequired)
    if (trimmedLabel.length < 1 || trimmedLabel.length > OWNER_SHORT_LABEL_MAX) {
      return setError(OWNERS_COPY.shortLabelInvalid)
    }
    setSubmitting(true)
    setError(null)
    try {
      if (owner) {
        await editOwner(owner.id, { name: trimmedName, short_label: trimmedLabel })
      } else {
        const nextOrder = owners.reduce((max, o) => Math.max(max, o.sort_order), 0) + 1
        await addOwner({
          name: trimmedName,
          short_label: trimmedLabel,
          sort_order: nextOrder,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err, OWNERS_COPY.saveFailed))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{owner ? OWNERS_COPY.editTitle : OWNERS_COPY.addTitle}</DialogTitle>
          <DialogDescription>{OWNERS_COPY.fieldShortLabelHint}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="contents">
          <DialogBody className="grid gap-4 py-1">
            <div className="grid gap-2">
              <Label htmlFor="owner-name">{OWNERS_COPY.fieldName}</Label>
              <Input
                id="owner-name"
                placeholder={OWNERS_COPY.fieldNamePlaceholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="owner-short-label">{OWNERS_COPY.fieldShortLabel}</Label>
              <Input
                id="owner-short-label"
                value={shortLabel}
                maxLength={OWNER_SHORT_LABEL_MAX}
                onChange={(e) => setShortLabel(e.target.value)}
                className="w-24"
              />
            </div>
          </DialogBody>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {OWNERS_COPY.cancel}
            </DialogClose>
            <Button type="submit" disabled={submitting}>
              {submitting ? OWNERS_COPY.saving : owner ? OWNERS_COPY.save : OWNERS_COPY.add}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Settings card: the owners inside this login (Component 22). */
export function OwnersCard() {
  const { owners, removeOwner } = useOwners()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Owner | null>(null)
  const [deleting, setDeleting] = useState<Owner | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  function openForm(owner: Owner | null) {
    setEditing(owner)
    setFormOpen(true)
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await removeOwner(deleting.id)
      setDeleting(null)
    } catch (err) {
      setDeleteError(errorMessage(err, OWNERS_COPY.deleteFailed))
    }
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{OWNERS_COPY.cardTitle}</CardTitle>
        <CardDescription>{OWNERS_COPY.cardDescription}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {owners.length === 0 ? (
          <p className="text-sm text-muted-foreground">{OWNERS_COPY.empty}</p>
        ) : (
          <ul className="divide-y">
            {owners.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium">{o.name}</span>
                  <span className="shrink-0 rounded-md border bg-muted/50 px-1.5 text-xs text-muted-foreground">
                    {o.short_label}
                  </span>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" className="shrink-0">
                        <MoreHorizontal className="size-4" />
                        <span className="sr-only">{OWNERS_COPY.actions}</span>
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openForm(o)}>
                      <Pencil className="size-4" />
                      {OWNERS_COPY.edit}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        setDeleteError(null)
                        setDeleting(o)
                      }}
                    >
                      <Trash2 className="size-4" />
                      {OWNERS_COPY.delete}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
        <Button size="sm" variant="outline" onClick={() => openForm(null)}>
          <Plus className="size-4" />
          {OWNERS_COPY.add}
        </Button>
      </CardContent>

      <OwnerForm open={formOpen} onOpenChange={setFormOpen} owner={editing} />

      <AlertDialog
        open={deleting != null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{OWNERS_COPY.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {OWNERS_COPY.deleteBody(deleting?.name ?? "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p className="text-sm text-destructive">{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel>{OWNERS_COPY.cancel}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              {OWNERS_COPY.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
