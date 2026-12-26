import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Copy, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { useMyPermissions } from "@/api/permissions.api"
import { queryKeys } from "@/lib/query-keys"
import type { MarketDataResponse } from "@/lib/types"
import { cn } from "@/lib/utils"
import { formatGrams, formatPercent, formatPrice } from "../../utils/formatters"
import { copyPrice } from "./copy-price"
import { EditProductDialog } from "./edit-product-dialog"
import type { DisplayProduct } from "./product-grouping"

/** Set on each table row behind `preview.v08`, so the product's name opens the row's detail. */
export const RowDetailContext = React.createContext<{ open: boolean; toggle: () => void } | null>(null)

/** One figure with its label. */
export function Fact({ label, value, tone }: { label: string; value: string; tone?: "price" | "buyback" }) {
    return (
        <div className="flex items-baseline justify-between gap-2">
            <span className="text-muted-foreground">{label}</span>
            <span className={cn("font-semibold tabular-nums", tone === "price" && "text-price-text", tone === "buyback" && "text-buyback-text")}>
                {value}
            </span>
        </div>
    )
}

/** VAT rate, stock (for those allowed to see it) and, when asked, weight. */
export function ProductFacts({ product, weight = true }: { product: DisplayProduct; weight?: boolean }) {
    const canSeeStock = useMyPermissions().can("feature.stock-levels")
    return (
        <>
            <Fact label="VAT" value={formatPercent(product.vatRate * 100)} />
            {canSeeStock && <Fact label="Stock" value={String(product.stock)} />}
            {weight && <Fact label="Weight" value={formatGrams(product.weight)} />}
        </>
    )
}

/** Admins only; the API refuses the change from anyone else. */
export function EditProductButton({ product, className }: { product: DisplayProduct; className?: string }) {
    const { isAdmin } = useAuth()
    return isAdmin ? <EditButton product={product} className={className} /> : null
}

function EditButton({ product, className }: { product: DisplayProduct; className?: string }) {
    const queryClient = useQueryClient()
    const [editing, setEditing] = React.useState<DisplayProduct | null>(null)
    // The table shortens a bar's name ("1oz Bar"); the editor gets the stored one, so saving never renames it.
    const edit = () => {
        const stored = queryClient.getQueryData<MarketDataResponse>(queryKeys.marketData.all)?.products.find((p) => p.id === product.id)
        if (stored) setEditing({ ...product, name: stored.name })
    }
    return (
        <>
            <Button type="button" variant="outline" className={cn("h-[44px] cursor-pointer gap-1.5", className)} onClick={edit}>
                <Pencil className="size-4" />
                Edit
            </Button>
            {editing && <EditProductDialog product={editing} open onOpenChange={(open) => !open && setEditing(null)} />}
        </>
    )
}

/** What opens under a product's row in the table. */
export function RowDetail({ product }: { product: DisplayProduct }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
            <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-6 gap-y-1">
                <Fact label="Premium" value={formatPercent(product.spreadSell * 100)} tone="price" />
                <Fact label="Discount" value={formatPercent(product.spreadBuy * 100)} tone="buyback" />
                {product.vatRate > 0 && <Fact label="Price ex. VAT" value={formatPrice(product.priceSellVatExcl)} />}
                <ProductFacts product={product} />
            </div>
            <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-[44px] cursor-pointer gap-1.5" onClick={() => copyPrice(product, "price")}>
                    <Copy className="size-4" />
                    Copy price
                </Button>
                <EditProductButton product={product} />
            </div>
        </div>
    )
}
