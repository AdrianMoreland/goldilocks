import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Copy, Pencil } from "lucide-react"
import { CARD_FEE_PERCENT } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { WithJargon } from "@/components/jargon-help"
import { preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useMyPermissions } from "@/api/permissions.api"
import { queryKeys } from "@/lib/query-keys"
import type { MarketDataResponse, Product } from "@/lib/types"
import { cn } from "@/lib/utils"
import { usePricingTools } from "../../context/pricing-tools-context"
import { formatEuro, formatGrams, formatPercent, formatPrice } from "../../utils/formatters"
import { useQuoteRows } from "./add-to-quote"
import { copyPrice } from "./copy-price"
import { EditProductDialog } from "./edit-product-dialog"
import type { DisplayProduct } from "./product-grouping"

/** Set on each table row behind `preview.v08`, so the product's name opens the row's detail. */
export const RowDetailContext = React.createContext<{ open: boolean; toggle: () => void } | null>(null)

/** The figures worked out from a product's prices, the same on the Product tab and in the row detail. */
export function productFigures(product: DisplayProduct | Product) {
    const marginEuro = product.priceSell - product.priceBuy
    return {
        pricePerGramSell: product.weight > 0 ? product.priceSell / product.weight : 0,
        pricePerGramBuy: product.weight > 0 ? product.priceBuy / product.weight : 0,
        marginEuro,
        marginPercent: product.priceBuy !== 0 ? (marginEuro / product.priceBuy) * 100 : 0,
        vatAmount: product.priceSell - product.priceSellVatExcl,
    }
}

export function formatUpdated(value: string | undefined) {
    if (!value) return "-"
    return new Intl.DateTimeFormat("en-IE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
}

/** Where the market value sits between Buyback and Price. */
export function SpreadBar({ product }: { product: DisplayProduct | Product }) {
    const span = product.priceSell - product.priceBuy || 1
    const marketPct = Math.max(0, Math.min(100, ((product.marketValue - product.priceBuy) / span) * 100))
    return (
        <div className="flex flex-col gap-1.5">
            <div className="bg-muted relative h-1.5 w-full rounded-full">
                <div
                    className="bg-foreground absolute top-1/2 size-2.5 rounded-full ring-2 ring-[var(--background)]"
                    style={{ left: `${marketPct}%`, transform: "translate(-50%, -50%)" }}
                    title="Market value"
                />
            </div>
            <div className="text-muted-foreground flex items-center justify-between text-[11px] tabular-nums">
                <span>Buyback</span>
                <span>Market {formatPrice(product.marketValue)}</span>
                <span>Price</span>
            </div>
        </div>
    )
}

/** v10: what only the Product tab showed. Price, Buyback and Market value are with their neighbours in each view. */
export function ProductTabFacts({ product }: { product: DisplayProduct }) {
    const { marginEuro, marginPercent, pricePerGramSell, pricePerGramBuy, vatAmount } = productFigures(product)
    return (
        <>
            <Fact label="SKU" value={product.sku} />
            <Fact label="Spread %" value={formatPercent(marginPercent)} />
            <Fact label={<WithJargon word="Spread" roomy>Spread (price − buyback)</WithJargon>} value={formatPrice(marginEuro)} />
            <Fact label="€/gram (price)" value={formatEuro(pricePerGramSell)} />
            <Fact label="€/gram (buyback)" value={formatEuro(pricePerGramBuy)} />
            <Fact label="VAT amount" value={formatPrice(vatAmount)} />
        </>
    )
}

/** v10: the Product tab's notes and spread bar. */
export function ProductNotes({ product }: { product: DisplayProduct }) {
    return (
        <div className="flex flex-col gap-2">
            <SpreadBar product={product} />
            <p className="text-muted-foreground text-xs">{product.description || "No description on file."}</p>
            <div className="text-muted-foreground text-[11px]">Last updated {formatUpdated(product.updatedAt)}</div>
        </div>
    )
}

/** v10: the premium says when the card fee is in the price, as the Product tab did. */
export function usePremiumText(product: DisplayProduct) {
    const { cardFee } = usePricingTools()
    const premium = formatPercent(product.spreadSell * 100)
    return preview.v10 && cardFee ? `${premium}, +${CARD_FEE_PERCENT}% fee` : premium
}

/**
 * v10: the Product tab's "Add to Quote". With the rows' own quote buttons (v09) it adds one; without them it does what
 * the tab did, and makes this product that metal's line.
 */
function AddProductButton({ product }: { product: DisplayProduct }) {
    const { openInTrade } = usePricingTools()
    const quote = useQuoteRows()
    return (
        <Button type="button" className="h-[44px] cursor-pointer gap-1.5" onClick={() => (quote ? quote.add(product) : openInTrade(product))}>
            Add to Quote
            <ArrowRight className="size-4" />
        </Button>
    )
}

/** One figure with its label. */
export function Fact({ label, value, tone }: { label: React.ReactNode; value: string; tone?: "price" | "buyback" }) {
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
            {weight && <Fact label="Weight" value={preview.v10 ? `${product.weight.toFixed(2)} g` : formatGrams(product.weight)} />}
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
    const premium = usePremiumText(product)
    const detail = (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
            <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-6 gap-y-1">
                {preview.v10 && (
                    <>
                        <Fact label={<WithJargon word="Price">Price</WithJargon>} value={formatPrice(product.priceSell)} tone="price" />
                        <Fact label={<WithJargon word="Buyback">Buyback</WithJargon>} value={formatPrice(product.priceBuy)} tone="buyback" />
                    </>
                )}
                <Fact label="Premium" value={premium} tone="price" />
                <Fact label="Discount" value={formatPercent(product.spreadBuy * 100)} tone="buyback" />
                {preview.v10 && <Fact label="Market value" value={formatPrice(product.marketValue)} />}
                {product.vatRate > 0 && <Fact label="Price ex. VAT" value={formatPrice(product.priceSellVatExcl)} />}
                <ProductFacts product={product} />
                {preview.v10 && <ProductTabFacts product={product} />}
            </div>
            <div className={cn("flex gap-2", preview.v10 && "flex-wrap")}>
                <Button type="button" variant="outline" className="h-[44px] cursor-pointer gap-1.5" onClick={() => copyPrice(product, "price")}>
                    <Copy className="size-4" />
                    Copy price
                </Button>
                {preview.v10 && <AddProductButton product={product} />}
                <EditProductButton product={product} />
            </div>
        </div>
    )
    if (!preview.v10) return detail
    return (
        <div className="flex flex-col gap-3">
            {detail}
            <div className="w-full max-w-md text-sm">
                <ProductNotes product={product} />
            </div>
        </div>
    )
}
