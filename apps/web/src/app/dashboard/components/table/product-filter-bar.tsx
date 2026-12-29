import { Search, X } from "lucide-react"
import type { Table } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { DataTableFacetedFilter } from "./data-table-faceted-filter"
import { CustomizeColumnsMenu } from "./customize-columns-menu"
import type { DisplayProduct } from "./product-grouping"
import { PRODUCT_TYPE_OPTIONS, PRICE_BUCKET_OPTIONS } from "./product-columns"
import { features } from "@/config/features"
import { Copy, Download } from "lucide-react"
import { CARD_FEE_PERCENT } from "@goldilocks/shared-types"

export interface DetailLevelSwitch {
    value: "simple" | "detailed"
    /** False until the person's settings are in: a change could not be saved yet. */
    ready: boolean
    onChange: (value: "simple" | "detailed") => void
}

interface ProductFilterBarProps {
    detailLevel?: DetailLevelSwitch
    table: Table<DisplayProduct>
    search: string
    onSearchChange: (value: string) => void
    isFiltered: boolean
    onResetFilters: () => void
    /** The redesign's status line: which metal, how many products, how many ticked, and the held price if there is one. */
    summary?: { metalLabel: string; count: number; selected: number; held: string | null; heldMetal?: string }
    onCopy?: () => void
    /** Saves the rows on screen as a CSV file. */
    onExport: () => void
    /** The card/cash fee is on, so every selling price below includes it. */
    cardFee: boolean
    onToggleCardFee: () => void
}

/** Search + faceted filters + the columns menu, above the product table. Search input has a stable id so the global "/" shortcut can focus it without prop-drilling a ref. */
export function ProductFilterBar({
    table,
    search,
    onSearchChange,
    isFiltered,
    onResetFilters,
    summary,
    onCopy,
    onExport,
    cardFee,
    onToggleCardFee,
    detailLevel,
}: ProductFilterBarProps) {
    const simple = detailLevel?.value === "simple"
    // v09: with no tick column (Simple) there is nothing to count or copy here.
    const tickable = table.getColumn("select")?.getIsVisible() !== false
    const levelSwitch = detailLevel && (
        <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={detailLevel.value}
            onValueChange={(value) => value && detailLevel.onChange(value as DetailLevelSwitch["value"])}
            disabled={!detailLevel.ready}
            aria-label="Detail level"
            data-own-keys
        >
            <ToggleGroupItem value="simple" className="h-8 flex-none cursor-pointer px-3 max-sm:h-[44px] pointer-coarse:h-[44px]">Simple</ToggleGroupItem>
            <ToggleGroupItem value="detailed" className="h-8 flex-none cursor-pointer px-3 max-sm:h-[44px] pointer-coarse:h-[44px]">Detailed</ToggleGroupItem>
        </ToggleGroup>
    )
    const feeButton = (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    variant={cardFee ? "default" : "outline"}
                    size="sm"
                    className="h-8 cursor-pointer px-2.5 font-bold tabular-nums"
                    aria-pressed={cardFee}
                    aria-label="Card or cash fee, +2%"
                    onClick={onToggleCardFee}
                >
                    +{CARD_FEE_PERCENT}%
                </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
                {cardFee
                    ? "Selling prices include the 2% card/cash fee. Click to remove it."
                    : "Add the 2% card/cash fee to every selling price. Buyback prices do not change."}
            </TooltipContent>
        </Tooltip>
    )

    const exportButton = (
        <Button
            variant="outline"
            size="sm"
            className="h-8 cursor-pointer"
            onClick={onExport}
            data-own-keys
            disabled={table.getRowModel().rows.length === 0}
            aria-label="Export CSV"
            title="Save the rows and columns on screen as a CSV file (opens in Excel)"
        >
            <Download /> CSV
        </Button>
    )

    return (
        <div className="flex flex-wrap items-center gap-2">
            {levelSwitch}
            <Tooltip>
              <TooltipTrigger asChild>
            <div className="relative w-full max-w-xs" data-tour="find">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    id="product-search-input"
                    placeholder="Search name or SKU… (/)"
                    value={search}
                    onChange={(e) => onSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            onSearchChange("")
                            e.currentTarget.blur()
                        }
                    }}
                    className="h-8 cursor-text pl-8"
                />
            </div>
              </TooltipTrigger>
              <TooltipContent side="bottom">Search by product name or SKU. Press / from anywhere to jump here, Esc to clear.</TooltipContent>
            </Tooltip>

            <DataTableFacetedFilter column={table.getColumn("productType")} title="Type" options={PRODUCT_TYPE_OPTIONS} />
            <DataTableFacetedFilter column={table.getColumn("priceBucket")} title="Price" options={PRICE_BUCKET_OPTIONS} />

            {isFiltered && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 cursor-pointer px-2" onClick={onResetFilters}>
                            Reset
                            <X />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Clear the search and every filter</TooltipContent>
                </Tooltip>
            )}

            {features.redesign && summary ? (
                <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
                    {summary.held && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                            <span aria-hidden className="bg-status-warn size-1.5 rounded-full" />
                            Held {summary.heldMetal ?? summary.metalLabel} {summary.held}
                        </span>
                    )}
                    <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                        {summary.metalLabel} · {summary.count} products{tickable && ` · ${summary.selected} selected`}
                    </span>
                    {tickable && summary.selected > 0 && onCopy && (
                        <Button variant="outline" size="sm" className="h-8 cursor-pointer" onClick={onCopy} title="Copy the ticked rows as a table">
                            <Copy /> Copy
                        </Button>
                    )}
                    {exportButton}
                    {feeButton}
                    {!simple && <CustomizeColumnsMenu table={table} />}
                </div>
            ) : (
                <div className="ml-auto flex items-center gap-2">
                    {exportButton}
                    {feeButton}
                    {!simple && <CustomizeColumnsMenu table={table} />}
                </div>
            )}
        </div>
    )
}
