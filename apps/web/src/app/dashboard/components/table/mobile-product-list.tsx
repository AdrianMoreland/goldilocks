import * as React from "react"
import type { Table as TanstackTable } from "@tanstack/react-table"
import { Check, ChevronDown, Copy, Plus, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { preview } from "@/config/features"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { cn } from "@/lib/utils"
import { formatGrams, formatPercent, formatPrice } from "../../utils/formatters"
import type { DisplayProduct } from "./product-grouping"
import { StockFlag } from "./stock-flag"
import { metalLabel } from "./metal-tabs"
import { AddToQuoteButton, useQuoteRows } from "./add-to-quote"
import { copyPrice, type PriceSide as Side } from "./copy-price"
import { EditProductButton, Fact as Detail, ProductFacts, ProductNotes, ProductTabFacts, usePremiumText } from "./row-detail"

const GROUP_LABELS = { bar: "Bars", coin: "Coins", bonded: "Bonded" } as const

interface MobileProductListProps {
    table: TanstackTable<DisplayProduct>
    isLoading?: boolean
    hasError?: boolean
    isFiltered?: boolean
    onResetFilters?: () => void
    onRetry?: () => void
    /** The metal on screen is held at a typed price: the list gets the same warm border as the table. */
    held?: boolean
    /** The list holds every metal (v01 search): each metal gets a heading. */
    metalHeadings?: boolean
}

/**
 * The product table on a phone. A wide table there pans in every direction, so each row shows only the product and
 * one price (Price or Buyback, from the switch above the list); tapping a row opens the rest under it. It reads the
 * same rows as the table, so search, filters, sorting, groups and the ticked rows (the quote) are shared.
 */
export function MobileProductList({ table, isLoading, hasError, isFiltered, onResetFilters, onRetry, held, metalHeadings }: MobileProductListProps) {
    const [side, setSide] = useUserPreference<Side>("phone-price-side", "price")
    const [openId, setOpenId] = React.useState<string | null>(null)
    const rows = table.getRowModel().rows
    // v09: a + on each row adds to the quote, and ticking is only for copying (not offered on Simple).
    const quote = useQuoteRows()
    const tickable = table.getColumn("select")?.getIsVisible() !== false

    return (
        <div data-product-list data-tour="products" className={cn("flex flex-col", held && "border-status-warn rounded-lg border-2")}>
            {/* Pinned while the page scrolls, so the choice of price is always in view. Pixel heights: the group headings pin
                right under it (top 56px) and the theme's spacing unit is compact. */}
            <div role="group" aria-label="Which price to show" data-tour="prices" className="bg-background sticky top-0 z-20 grid h-[56px] grid-cols-2 items-center gap-1">
                <SideButton active={side === "price"} tone="price" onClick={() => setSide("price")}>Price</SideButton>
                <SideButton active={side === "buyback"} tone="buyback" onClick={() => setSide("buyback")}>Buyback</SideButton>
            </div>

            {rows.length === 0 ? (
                <EmptyList isLoading={isLoading} hasError={hasError} isFiltered={isFiltered} onResetFilters={onResetFilters} onRetry={onRetry} />
            ) : (
                <ul className="divide-border flex flex-col divide-y">
                    {rows.map((row, i) => {
                        const p = row.original
                        const group = p.productType
                        // A group heading starts each run of bars, coins or bonded (rows arrive grouped).
                        const newMetal = metalHeadings && (i === 0 || rows[i - 1].original.metalType !== p.metalType)
                        const header = newMetal || i === 0 || rows[i - 1].original.productType !== group ? group : null
                        const open = openId === row.id
                        const selected = row.getIsSelected()
                        return (
                            <React.Fragment key={row.id}>
                                {newMetal && <li className="px-1 pt-3 text-base font-bold">{metalLabel(p.metalType)}</li>}
                                {header && (
                                    <li className="bg-background text-muted-foreground sticky top-[56px] z-10 flex justify-between px-1 pt-3 pb-1.5 text-xs font-semibold tracking-wide uppercase">
                                        <span>{GROUP_LABELS[header]}</span>
                                        <span className="tabular-nums">{rows.filter((r) => r.original.productType === header && (!metalHeadings || r.original.metalType === p.metalType)).length}</span>
                                    </li>
                                )}
                                <li className={cn(open && "bg-card rounded-lg")}>
                                    <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-expanded={open}
                                        onClick={() => setOpenId(open ? null : row.id)}
                                        className="flex min-h-[56px] min-w-0 flex-1 cursor-pointer items-center gap-3 px-1 py-2 text-left"
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1.5 text-base font-semibold">
                                                {p.favourite && <Star aria-label="Favourite" className="fill-primary text-primary-text size-3.5 shrink-0" />}
                                                <span className="truncate">{p.name}</span>
                                            </span>
                                            <span className="text-muted-foreground block text-xs tabular-nums">
                                                {formatGrams(p.weight)}
                                                {(quote ? quote.has(p.id) : selected) && " · in quote"}
                                                <StockFlag productId={p.id} className="ml-2" />
                                            </span>
                                        </span>
                                        <span
                                            className={cn(
                                                "text-lg font-bold tabular-nums",
                                                side === "price" ? "text-price-text" : "text-buyback-text",
                                            )}
                                        >
                                            {formatPrice(side === "price" ? p.priceSell : p.priceBuy)}
                                        </span>
                                        <ChevronDown aria-hidden className={cn("text-muted-foreground size-[18px] shrink-0 transition-transform", open && "rotate-180")} />
                                    </button>
                                    <AddToQuoteButton product={p} compact />
                                    </div>
                                    {open && (
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 px-1 pb-3 text-sm">
                                            <Detail label="Price" value={formatPrice(p.priceSell)} tone="price" />
                                            <Detail label="Buyback" value={formatPrice(p.priceBuy)} tone="buyback" />
                                            <PremiumDetail product={p} />
                                            <Detail label="Discount" value={formatPercent(p.spreadBuy * 100)} tone="buyback" />
                                            {p.vatRate > 0 && <Detail label="Price ex. VAT" value={formatPrice(p.priceSellVatExcl)} />}
                                            <Detail label="Market value" value={formatPrice(p.marketValue)} />
                                            {(preview.v08 || preview.v10) && <ProductFacts product={p} />}
                                            {preview.v10 && (
                                                // One to a line: the longer labels would wrap in half the width.
                                                <div className="col-span-2 flex flex-col gap-1.5">
                                                    <ProductTabFacts product={p} />
                                                    <ProductNotes product={p} />
                                                </div>
                                            )}
                                            <div className="col-span-2 mt-2 grid grid-cols-2 gap-2">
                                                {tickable && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        aria-pressed={selected}
                                                        className="h-[44px] cursor-pointer gap-1.5"
                                                        onClick={() => row.toggleSelected(!selected)}
                                                    >
                                                        {selected ? <Check className="size-4" /> : <Plus className="size-4" />}
                                                        {quote ? (selected ? "Ticked" : "Tick to copy") : selected ? "In quote" : "Add to quote"}
                                                    </Button>
                                                )}
                                                <Button type="button" variant="outline" className={cn("h-[44px] cursor-pointer gap-1.5", !tickable && "col-span-2")} onClick={() => copyPrice(p, side)}>
                                                    <Copy className="size-4" />
                                                    Copy {side === "price" ? "Price" : "Buyback"}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    aria-pressed={!!p.favourite}
                                                    className="col-span-2 h-[44px] cursor-pointer gap-1.5"
                                                    onClick={() => table.options.meta?.toggleFavourite?.(p.id)}
                                                >
                                                    <Star className={cn("size-4", p.favourite && "fill-primary text-primary-text")} />
                                                    {p.favourite ? "Remove from favourites" : "Add to favourites"}
                                                </Button>
                                                {preview.v08 && <EditProductButton product={p} className="col-span-2" />}
                                            </div>
                                        </div>
                                    )}
                                </li>
                            </React.Fragment>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}

function PremiumDetail({ product }: { product: DisplayProduct }) {
    return <Detail label="Premium" value={usePremiumText(product)} tone="price" />
}

function SideButton({ active, tone, onClick, children }: { active: boolean; tone: "price" | "buyback"; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                "h-[40px] cursor-pointer rounded-lg text-sm font-bold transition-colors",
                !active && "bg-muted text-muted-foreground",
                active && tone === "price" && "bg-price text-black",
                active && tone === "buyback" && "bg-buyback text-black",
            )}
        >
            {children}
        </button>
    )
}

function EmptyList({ isLoading, hasError, isFiltered, onResetFilters, onRetry }: Omit<MobileProductListProps, "table" | "held" | "metalHeadings">) {
    if (isLoading) {
        return (
            <div aria-hidden className="flex flex-col gap-3 py-3">
                {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
        )
    }
    if (hasError) {
        return (
            <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center text-sm">
                <b className="text-foreground">Could not load the products</b>
                <span>The price service did not answer. Prices on screen may be out of date.</span>
                {onRetry && <Button variant="outline" className="h-[44px] cursor-pointer" onClick={onRetry}>Try again</Button>}
            </div>
        )
    }
    if (isFiltered) {
        return (
            <p className="text-muted-foreground py-8 text-center text-sm">
                No products match these filters.{" "}
                {onResetFilters && (
                    <Button variant="link" className="h-auto cursor-pointer p-0" onClick={onResetFilters}>
                        Clear filters
                    </Button>
                )}
            </p>
        )
    }
    return <p className="text-muted-foreground py-8 text-center text-sm">No products for this metal yet.</p>
}
