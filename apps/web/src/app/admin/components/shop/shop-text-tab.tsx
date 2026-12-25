import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { SHOP_DESCRIPTION_MAX, type RawProduct } from "@goldilocks/shared-types"
import { useProductsApi } from "@/api/products.api"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { queryKeys } from "@/lib/query-keys"
import { Panel, PanelEmpty } from "../panel"

/** Unsaved text, with the product version it was started from so a newer change is not overwritten. */
type Draft = { text: string; updatedAt: string }

/** Edits the text the public shop shows on each product's page. */
export function ShopTextTab() {
    const api = useProductsApi()
    const products = useQuery({ queryKey: queryKeys.admin.shopText, queryFn: api.getStoredProducts })
    const sorted = [...(products.data ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    const [selected, setSelected] = React.useState<number | null>(null)
    const [drafts, setDrafts] = React.useState<Record<number, Draft>>({})
    const product = sorted.find((p) => p.id === selected)

    const setDraft = (id: number, draft: Draft | null) =>
        setDrafts((all) => {
            const next = { ...all }
            if (draft) next[id] = draft
            else delete next[id]
            return next
        })

    return (
        <Panel title="Shop text" description="Shown to the public on the product's page in the shop. The product's internal description is never shown there.">
            {!products.data ? (
                <PanelEmpty>{products.isError ? "The products could not be loaded." : "Loading products…"}</PanelEmpty>
            ) : (
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <Label htmlFor="shop-text-product">Product</Label>
                        <Select value={selected === null ? "" : String(selected)} onValueChange={(v) => setSelected(Number(v))}>
                            <SelectTrigger id="shop-text-product" className="w-full max-w-md cursor-pointer">
                                <SelectValue placeholder="Choose a product" />
                            </SelectTrigger>
                            <SelectContent>
                                {sorted.map((p) => (
                                    <SelectItem key={p.id} value={String(p.id)}>
                                        {p.name}
                                        {p.shopDescription ? " · has text" : ""}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {product && <Editor key={product.id} product={product} draft={drafts[product.id]} onDraft={(d) => setDraft(product.id, d)} />}
                </div>
            )}
        </Panel>
    )
}

function Editor({ product, draft, onDraft }: { product: RawProduct; draft: Draft | undefined; onDraft: (draft: Draft | null) => void }) {
    const api = useProductsApi()
    const queryClient = useQueryClient()
    const [saving, setSaving] = React.useState(false)
    const stored = product.shopDescription ?? ""
    const text = draft?.text ?? stored
    const changed = text.trim() !== stored

    const save = async () => {
        setSaving(true)
        try {
            await api.updateShopDescription(product.id, { shopDescription: text, expectedUpdatedAt: draft?.updatedAt ?? product.updatedAt })
            await queryClient.invalidateQueries({ queryKey: queryKeys.admin.shopText })
            onDraft(null)
            toast.success(text.trim() ? `Shop text saved for ${product.name}` : `Shop text removed from ${product.name}`)
        } catch {
            // useApi already shows an error toast on failure
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="shop-text">Text</Label>
                <Textarea
                    id="shop-text"
                    className="min-h-40"
                    maxLength={SHOP_DESCRIPTION_MAX}
                    value={text}
                    onChange={(e) => onDraft({ text: e.target.value, updatedAt: draft?.updatedAt ?? product.updatedAt })}
                />
                <p className="text-muted-foreground text-xs tabular-nums">
                    {text.length} of {SHOP_DESCRIPTION_MAX} characters. Save it empty to remove it from the shop.
                </p>
                <div className="flex gap-2">
                    <Button className="cursor-pointer" disabled={!changed || saving} onClick={save}>
                        {saving ? "Saving…" : "Save"}
                    </Button>
                    {draft && (
                        <Button variant="outline" className="cursor-pointer" disabled={saving} onClick={() => onDraft(null)}>
                            Discard changes
                        </Button>
                    )}
                </div>
            </div>
            <section aria-label="Preview" className="flex min-w-0 flex-col gap-1.5">
                <h3 className="text-sm font-medium">Preview</h3>
                <div className="flex flex-col gap-3 rounded-lg border p-4">
                    <p className="text-lg font-semibold">{product.name}</p>
                    {text.trim() ? (
                        <p className="text-sm leading-relaxed break-words whitespace-pre-line">{text.trim()}</p>
                    ) : (
                        <p className="text-muted-foreground text-sm">No text: the product page shows none.</p>
                    )}
                </div>
            </section>
        </div>
    )
}
