import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useProductsApi } from "@/api/products.api"
import { queryKeys } from "@/lib/query-keys"
import type { Product } from "@goldilocks/shared-types"
import { ProductFormFields, productFormErrors, productToForm, toProductBody, type ProductFormValues } from "./product-form"
import { DiscardPrompt, useDiscardGuard } from "./unsaved-changes"

interface EditProductDialogProps {
    /** A single real product — never a merged "avg of N mints" display row. */
    product: Product
    open: boolean
    onOpenChange: (open: boolean) => void
}

/** Admin-only editor for every stored field of one product. */
export function EditProductDialog({ product, open, onOpenChange }: EditProductDialogProps) {
    const api = useProductsApi()
    const queryClient = useQueryClient()

    const [form, setForm] = React.useState<ProductFormValues>(() => productToForm(product))
    const [attempted, setAttempted] = React.useState(false)
    const [saving, setSaving] = React.useState(false)

    React.useEffect(() => {
        if (!open) return
        setForm(productToForm(product))
        setAttempted(false)
    }, [open, product])

    const dirty = JSON.stringify(form) !== JSON.stringify(productToForm(product))
    const guard = useDiscardGuard(open && dirty && !saving, onOpenChange)
    const invalid = Object.keys(productFormErrors(form)).length > 0

    const handleSave = async () => {
        if (invalid) {
            setAttempted(true)
            return
        }

        setSaving(true)
        try {
            await api.updateProduct(product.id, { ...toProductBody(form), expectedUpdatedAt: product.updatedAt })
            await queryClient.invalidateQueries({ queryKey: queryKeys.marketData.all })
            toast.success(`${form.name.trim()} updated`)
            onOpenChange(false)
        } catch {
            // useApi already shows an error toast on failure
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={guard.onOpenChange}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Edit product</DialogTitle>
                    <DialogDescription>{product.name} · {product.sku}</DialogDescription>
                </DialogHeader>

                <ProductFormFields
                    idPrefix={`edit-product-${product.id}`}
                    form={form}
                    onChange={setForm}
                    showAllErrors={attempted}
                />
                {attempted && invalid && <p className="text-destructive text-sm">Fix the fields marked above.</p>}

                {guard.asking ? (
                    <DiscardPrompt onKeep={guard.keep} onDiscard={guard.discard} />
                ) : (
                    <DialogFooter>
                        <Button type="button" variant="outline" className="cursor-pointer" onClick={() => guard.onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="button" className="cursor-pointer" disabled={saving} onClick={handleSave}>
                            {saving ? "Saving…" : "Save changes"}
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    )
}
