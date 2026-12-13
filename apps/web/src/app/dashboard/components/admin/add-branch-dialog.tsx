import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAdminApi } from "@/api/admin.api"
import { queryKeys } from "@/lib/query-keys"
import { CurrencyEnum, type Branch, type BranchRegion } from "@goldilocks/shared-types"
import { z } from "zod"

interface AddBranchDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** When set, the dialog edits this branch instead of creating a new one. */
    branch?: Branch
}

type Currency = z.infer<typeof CurrencyEnum>

const CURRENCIES: Currency[] = ["EUR", "USD", "GBP"]

const EMPTY_FORM = {
    name: "",
    address: "",
    phone: "",
    openingHours: "",
    email: "",
    whatsapp: "",
    currency: "EUR" as Currency,
    region: "IE" as BranchRegion,
}

function formFor(branch?: Branch) {
    if (!branch) return EMPTY_FORM
    return {
        name: branch.name,
        address: branch.address ?? "",
        phone: branch.phone ?? "",
        openingHours: branch.openingHours ?? "",
        email: branch.email ?? "",
        whatsapp: branch.whatsapp ?? "",
        currency: branch.currency,
        region: branch.region,
    }
}

/** Admin-only dialog to add a branch, or (with `branch`) edit its details. Opened from the Admin Panel. */
export function AddBranchDialog({ open, onOpenChange, branch }: AddBranchDialogProps) {
    const editing = !!branch
    const api = useAdminApi()
    const queryClient = useQueryClient()
    const [form, setForm] = React.useState(EMPTY_FORM)
    const [saving, setSaving] = React.useState(false)

    React.useEffect(() => {
        if (open) setForm(formFor(branch))
    }, [open, branch])

    const handleSave = async () => {
        if (!form.name.trim()) {
            toast.error("Branch name is required")
            return
        }

        setSaving(true)
        try {
            if (branch) {
                // Empty text clears the field (null), so an admin can remove a stale phone or hours.
                await api.updateBranch(branch.id, {
                    name: form.name.trim(),
                    address: form.address.trim() || null,
                    phone: form.phone.trim() || null,
                    openingHours: form.openingHours.trim() || null,
                    email: form.email.trim() || null,
                    whatsapp: form.whatsapp.trim() || null,
                    region: form.region,
                })
            } else {
                await api.createBranch({
                    name: form.name.trim(),
                    address: form.address.trim() || undefined,
                    phone: form.phone.trim() || undefined,
                    openingHours: form.openingHours.trim() || undefined,
                    email: form.email.trim() || undefined,
                    whatsapp: form.whatsapp.trim() || undefined,
                    currency: form.currency,
                    region: form.region,
                })
            }
            await queryClient.invalidateQueries({ queryKey: queryKeys.admin.branches })
            toast.success(`${form.name} ${editing ? "saved" : "created"}`)
            onOpenChange(false)
        } catch {
            // useApi already shows an error toast on failure
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>{editing ? "Edit branch" : "Add branch"}</DialogTitle>
                    <DialogDescription>
                        {editing ? "Update this branch's details. Leave a field empty to clear it." : "Create a new branch location."}
                    </DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-2 gap-3 py-2">
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">Name</Label>
                        <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">Address</Label>
                        <Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">Phone</Label>
                        <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">Email</Label>
                        <Input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">WhatsApp</Label>
                        <Input value={form.whatsapp} onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-1">
                        <Label className="text-xs">Opening hours</Label>
                        <Input value={form.openingHours} onChange={(e) => setForm((f) => ({ ...f, openingHours: e.target.value }))} />
                    </div>
                    <div className="flex flex-col gap-1">
                        <Label className="text-xs">Currency</Label>
                        <Select disabled={editing} value={form.currency} onValueChange={(v) => setForm((f) => ({ ...f, currency: v as Currency }))}>
                            <SelectTrigger className="w-full cursor-pointer">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {CURRENCIES.map((c) => (
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                        <Label className="text-xs">Region</Label>
                        <Select value={form.region} onValueChange={(v) => setForm((f) => ({ ...f, region: v as BranchRegion }))}>
                            <SelectTrigger className="w-full cursor-pointer">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="IE">Ireland (full app)</SelectItem>
                                <SelectItem value="UK">UK (no Pricing Workbook)</SelectItem>
                                <SelectItem value="ES">ES (Spain)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="button" className="cursor-pointer" disabled={saving} onClick={handleSave}>
                        {saving ? (editing ? "Saving…" : "Creating…") : editing ? "Save" : "Create"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
