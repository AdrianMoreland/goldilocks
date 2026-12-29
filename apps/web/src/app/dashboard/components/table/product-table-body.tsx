import * as React from "react"
import { flexRender, type Table as TanstackTable } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useRowNavigation } from "@/hooks/use-row-navigation.hook"
import { ProductRow } from "./product-columns"
import type { DisplayProduct } from "./product-grouping"
import { features, preview } from "@/config/features"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { metalLabel } from "./metal-tabs"
import { useQuoteRows } from "./add-to-quote"

interface ProductTableBodyProps {
    table: TanstackTable<DisplayProduct>
    columnCount: number
    /** The list holds every metal (v01 search): each metal gets a heading. */
    metalHeadings?: boolean
    isLoading?: boolean
    hasError?: boolean
    isFiltered?: boolean
    onResetFilters?: () => void
    /** The metal on screen is held at a typed price: the table gets a warm border so the quote cannot be mistaken for live. */
    held?: boolean
    onRetry?: () => void
}

const GROUP_LABELS = { bar: "Bars", coin: "Coins", bonded: "Bonded" } as const

export function ProductTableBody({
    table,
    columnCount,
    metalHeadings,
    isLoading,
    hasError,
    isFiltered,
    onResetFilters,
    held,
    onRetry,
}: ProductTableBodyProps) {
    const rows = table.getRowModel().rows
    const quote = useQuoteRows()
    // v09: with no tick column (Simple), Enter or Space adds the highlighted row to the quote.
    const tickable = table.getColumn("select")?.getIsVisible() !== false
    const { focusedRowId } = useRowNavigation(rows, quote && !tickable ? (row) => quote.add(row.original) : undefined)
    // v08: one row's detail is open at a time. v10 opens it too, as it holds what the Product tab showed.
    const [openId, setOpenId] = React.useState<string | null>(null)
    let lastGroup: DisplayProduct["productType"] | null = null
    let lastMetal: DisplayProduct["metalType"] | null = null

    return (
        <div data-product-table data-no-tick={tickable ? undefined : true} className={cn("phone:flex-none phone:overflow-x-auto flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border", features.redesign && held && "border-status-warn border-2")}>
            {/* flex-1 (not h-full) — this sits below the new ProductFilterBar
                row now, so it needs to shrink to make room for that sibling
                rather than claiming 100% of TabsContent's height regardless.
                That's also what was silently breaking the header's
                position:sticky: with h-full, this div (and its inner
                overflow-y-auto child) never actually got a bounded height
                once a sibling existed above it, so nothing here truly
                scrolled - sticky had no real scroll container to lock to. */}
            <div className="phone:flex-none phone:overflow-visible min-h-0 flex-1 overflow-y-auto">
                {/* A plain <table>, not the shared <Table> wrapper: that wrapper is its own
                    overflow container, so the sticky header pinned to it instead of to the
                    scrolling div above and rows slid up past the header. Here the div above is
                    the only scroller, so the header pins to its top edge and rows are cut off
                    at the header's bottom edge. */}
                <table data-slot="table" className="type-table-item w-full caption-bottom text-base">
                    <TableHeader className="bg-muted">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead
                                        key={header.id}
                                        data-tour={header.column.id === "priceSell" || header.column.id === "priceBuy" ? "prices" : undefined}
                                        colSpan={header.colSpan}
                                        // Sticky on each cell rather than on <thead> — sticky
                                        // positioning on a <thead> is unreliable across browsers'
                                        // table layout implementations; per-cell is the robust form.
                                        // Solid even when the active theme makes --muted translucent: the muted tint is
                                        // laid over the opaque page colour so scrolled rows can never show through.
                                        style={{ backgroundImage: "linear-gradient(var(--muted), var(--muted))", backgroundColor: "var(--background)" }}
                                        className="type-table-head sticky top-0 z-10 px-3 py-1.5 text-base font-bold shadow-[inset_0_-1px_0_var(--border)]"
                                    >
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody className={tickable ? "**:data-[slot=table-cell]:first:w-8" : undefined}>
                        {rows.length ? (
                            rows.map((row) => {
                                const group = row.original.productType
                                const metal = row.original.metalType
                                const showMetalHeader = metalHeadings && metal !== lastMetal
                                const showGroupHeader = showMetalHeader || group !== lastGroup
                                lastGroup = group
                                lastMetal = metal

                                return (
                                    <React.Fragment key={row.id}>
                                        {showMetalHeader && (
                                            <TableRow className="bg-muted hover:bg-muted">
                                                <TableCell colSpan={columnCount} className="px-3 py-1.5 text-sm font-bold">
                                                    {metalLabel(metal)}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                        {showGroupHeader && (
                                            <TableRow className="bg-muted/40 hover:bg-muted/40">
                                                <TableCell
                                                    colSpan={columnCount}
                                                    className="text-muted-foreground px-3 py-1.5 text-xs font-semibold tracking-wide uppercase"
                                                >
                                                    {GROUP_LABELS[group]}
                                                    {features.redesign && ` · ${rows.filter((r) => r.original.productType === group && (!metalHeadings || r.original.metalType === metal)).length}`}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                        <ProductRow
                                            row={row}
                                            isFocused={row.id === focusedRowId}
                                            detail={preview.v08 || preview.v10 ? { open: openId === row.id, toggle: () => setOpenId((id) => (id === row.id ? null : row.id)) } : undefined}
                                        />
                                    </React.Fragment>
                                )
                            })
                        ) : features.redesign && isLoading ? (
                            Array.from({ length: 7 }, (_, i) => (
                                <TableRow key={i} aria-hidden className="hover:bg-transparent">
                                    <TableCell colSpan={columnCount} className="px-3 py-3">
                                        <Skeleton className="h-3.5 w-3/5" />
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow className="hover:bg-transparent">
                                <TableCell colSpan={columnCount} className="text-muted-foreground h-24 text-center">
                                    <EmptyTableMessage
                                        isLoading={isLoading}
                                        hasError={hasError}
                                        isFiltered={isFiltered}
                                        onResetFilters={onResetFilters}
                                        onRetry={onRetry}
                                    />
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </table>
            </div>
        </div>
    )
}

/** One message per reason the table is empty — "No results." used to cover loading, a failed fetch, and a too-narrow filter alike. */
function EmptyTableMessage({
    isLoading,
    hasError,
    isFiltered,
    onResetFilters,
    onRetry,
}: Omit<ProductTableBodyProps, "table" | "columnCount" | "metalHeadings">) {
    if (isLoading) return <>Loading products…</>
    if (features.redesign && hasError) {
        return (
            <div className="flex flex-col items-center gap-2 py-4">
                <b className="text-foreground">Could not load the products</b>
                <span className="text-xs">The price service did not answer. Prices on screen may be out of date.</span>
                {onRetry && <Button variant="outline" size="sm" className="cursor-pointer" onClick={onRetry}>Try again</Button>}
            </div>
        )
    }
    if (hasError) return <>Couldn&apos;t load products from the server. Check your connection and press refresh in the top bar; if it keeps failing, tell an admin.</>
    if (isFiltered) {
        return (
            <>
                No products match these filters.{" "}
                {onResetFilters && (
                    <Button variant="link" className="h-auto cursor-pointer p-0" onClick={onResetFilters}>
                        Clear filters
                    </Button>
                )}
            </>
        )
    }
    return <>No products for this metal yet.</>
}
