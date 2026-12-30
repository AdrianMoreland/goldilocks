"use client"

import * as React from "react"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import type { MetalType, Product } from "@/lib/types"
import { useProductTable } from "@/hooks/use-product-table"
import { publishCardFee, usePricingRequest } from "@/lib/pricing-request"
import { useOptionalAssistantDock } from "@/contexts/docks-context"
import { ProductFilterBar, type DetailLevelSwitch } from "./product-filter-bar"
import { FilteredNotice } from "./filtered-notice"
import { ProductTableBody } from "./product-table-body"
import { MobileProductList } from "./mobile-product-list"
import { QuoteRowsProvider } from "./add-to-quote"
import { useMediaQuery } from "@/hooks/use-media-query.hook"
import { METAL_TABS } from "./metal-tabs"
import { usePricingTools } from "../../context/pricing-tools-context"
import { useSpotPrices } from "../../context/spot-prices-context"
import { features, preview } from "@/config/features"
import { feeProducts } from "@/lib/card-fee"
import { formatSpot } from "../../utils/formatters"
import { copyRowsToClipboard } from "./copy-rows-button"
import { downloadProductCsv } from "./export-csv"
import { nameMixedMetals } from "../../utils/easy-copy-rows"
import type { DisplayProduct } from "./product-grouping"

interface DataTableProps {
    data: Product[]
    activeMetal?: MetalType | null
    /**
     * Fires whenever the table's own metal tab changes, so the page can
     * mirror it into the cards' `selectedMetal` (and the chart's).
     */
    onActiveMetalChange?: (metal: MetalType) => void
    isLoading?: boolean
    hasError?: boolean
    /** Fetches the prices again; offered next to the load-failed message. */
    onRetry?: () => void
    /** Goes up each time the person picks a metal (card or shortcut), even the one already on. */
    metalPicks?: number
    /** v08: the Simple / Detailed switch above the table; absent with the card off. */
    detailLevel?: DetailLevelSwitch
}

// Start on the tab the page already has selected. Starting on Gold while a remembered
// metal is, say, Silver makes the two sync effects below overwrite each other forever.
function initialTabFor(metal?: MetalType | null) {
    return METAL_TABS.find((t) => t.metalType === metal)?.value ?? "gold"
}

export function DataTable({ data, activeMetal, onActiveMetalChange, isLoading, hasError, onRetry, metalPicks = 0, detailLevel }: DataTableProps) {
    const simple = detailLevel?.value === "simple"
    const { setActiveMetal, rowSelection, setRowSelection, tableCopySource, pendingTradeList, cardFee, setCardFee, focusTradeQuantity, setActiveTab, openTools, setMarketModeOpen, setTransactionType } = usePricingTools()
    const priced = React.useMemo(() => (cardFee ? feeProducts(data) : data), [data, cardFee])
    // rowSelection is owned by pricing-tools-context (not local state) so the
    // Trade tab can also write to it — removing a cart item there unchecks
    // the matching row here. See use-trade-tools.hook.ts / trade-tab.tsx.
    const { table, selectedTab, setSelectedTab, displayProducts, selectedProducts, search, setSearch, isFiltered, resetFilters, unfilteredIds, searchingAll } =
        useProductTable(priced, rowSelection, setRowSelection, initialTabFor(activeMetal), simple)

    // The Trade tab's Easy Copy button copies whatever is ticked here, in the
    // columns currently shown. A ref, not state: it is only read on click, and
    // publishing it as state would re-render the whole page on every keystroke.
    React.useEffect(() => {
        tableCopySource.current = {
            selectedProducts,
            products: displayProducts,
            visibleColumnIds: table.getVisibleLeafColumns().map((c) => c.id),
            simple,
        }
    })

    // v01: picking a metal while searching every metal clears the search.
    const seenPicks = React.useRef(metalPicks)
    React.useEffect(() => {
        if (seenPicks.current === metalPicks) return
        seenPicks.current = metalPicks
        if (preview.v01) setSearch("")
    }, [metalPicks, setSearch])

    // `activeMetal` (the page's saved/selected metal) is the single source of truth:
    // it flows one way into the table's tab and the pricing tools' metal mode. A card
    // click or a restored preference lands here; tab clicks go through handleTabChange.
    // Syncing the other way in an effect made the two overwrite each other forever.
    React.useEffect(() => {
        if (!activeMetal) return
        const tab = METAL_TABS.find((t) => t.metalType === activeMetal)?.value
        if (tab) setSelectedTab(tab)
        setActiveMetal(activeMetal)
    }, [activeMetal, setSelectedTab, setActiveMetal])

    // "Open in Trade tool" from the notebook moves the page's metal too, so the table and cards match the list.
    React.useEffect(() => {
        if (pendingTradeList) onActiveMetalChange?.(pendingTradeList.metal)
    }, [pendingTradeList, onActiveMetalChange])

    // A tab click also moves the pricing tools' metal mode and the cards/chart's
    // selected metal, so the small tab buttons never leave them on a stale metal.
    // The redesign shows what is held for the metal on screen: a warm border round the table and the held price in the toolbar.
    const spot = useSpotPrices()
    // A phone held upright: the wide table pans in every direction there, so it becomes a list (landscape keeps the table).
    const narrow = useMediaQuery("(max-width: 639.98px)")
    const tab = METAL_TABS.find((t) => t.value === selectedTab)
    const heldSpot = (metal: MetalType) =>
        features.redesign && spot.overriddenMetals.includes(metal) && spot.displayPrices[metal] !== undefined
            ? formatSpot(metal, spot.displayPrices[metal])
            : null
    // A search over every metal warns for each held metal that is in the list.
    const listed = table.getFilteredRowModel().rows
    const heldPrice = searchingAll
        ? METAL_TABS.filter((t) => listed.some((r) => r.original.metalType === t.metalType) && heldSpot(t.metalType) !== null)
              .map((t) => `${t.label} ${heldSpot(t.metalType)}`)
              .join(" · ") || null
        : tab
          ? heldSpot(tab.metalType)
          : null
    // v01: names in a copy or export of several metals carry the metal.
    const forCopy = (rows: DisplayProduct[]) => (preview.v01 ? nameMixedMetals(rows) : rows)

    // v09: the rows' buttons read the Trade tool's list.
    const Rows = preview.v09 ? QuoteRowsProvider : React.Fragment

    const handleTabChange = (value: string) => {
        setSelectedTab(value as typeof selectedTab)
        const metalType = METAL_TABS.find((t) => t.value === value)?.metalType
        if (!metalType) return
        setActiveMetal(metalType)
        onActiveMetalChange?.(metalType)
    }

    // v20: the search box prices its results as this table does.
    React.useEffect(() => {
        publishCardFee(cardFee)
        return () => publishCardFee(false)
    }, [cardFee])

    const assistant = useOptionalAssistantDock()

    // What the search box (v20) or the Today page (v17) asked for. Declared after the effect that follows the page's metal, so it wins on arrival.
    usePricingRequest((request) => {
        // The assistant takes the tools' slot, so it makes way, as the tools shortcut does.
        if (request.kind !== "product" && assistant?.open) assistant.close()
        if (request.kind === "quote") {
            if (request.side) setTransactionType(request.side)
            return focusTradeQuantity()
        }
        if (request.kind === "market-mode") {
            if (request.button) return setMarketModeOpen(true)
            setActiveTab("settings")
            return openTools()
        }
        const asked = METAL_TABS.find((t) => t.metalType === request.metalType)?.value
        if (asked) handleTabChange(asked)
        resetFilters()
        setSearch(request.sku)
    })

    return (
        <Tabs
            value={selectedTab}
            onValueChange={handleTabChange}
            className="phone:h-auto phone:flex-none flex h-full min-h-0 w-full flex-1 flex-col justify-start gap-3"
        >
            <TabsContent
                value={selectedTab}
                className="phone:flex-none phone:overflow-visible relative flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 lg:px-6"
            >
                <ProductFilterBar
                    table={table}
                    search={search}
                    onSearchChange={setSearch}
                    isFiltered={isFiltered}
                    onResetFilters={resetFilters}
                    summary={{
                        metalLabel: searchingAll ? "All metals" : (tab?.label ?? ""),
                        heldMetal: searchingAll ? "" : undefined,
                        count: table.getFilteredRowModel().rows.length,
                        selected: selectedProducts.length,
                        held: heldPrice,
                    }}
                    detailLevel={detailLevel}
                    cardFee={cardFee}
                    onToggleCardFee={() => setCardFee((on) => !on)}
                    onExport={() =>
                        downloadProductCsv(
                            forCopy(table.getRowModel().rows.map((row) => row.original)),
                            table.getVisibleLeafColumns().map((c) => c.id),
                            searchingAll ? "search" : selectedTab,
                            cardFee,
                        )
                    }
                    onCopy={() => copyRowsToClipboard(forCopy(selectedProducts), table.getVisibleLeafColumns().map((c) => c.id))}
                />

                {preview.v02 && isFiltered && data.length > 0 && (
                    <FilteredNotice
                        shown={listed.length}
                        total={unfilteredIds.size}
                        beyond={preview.v01 && listed.some((r) => !unfilteredIds.has(r.original.id))}
                        onShowAll={resetFilters}
                    />
                )}

                <Rows>
                {narrow ? (
                    <MobileProductList
                        table={table}
                        metalHeadings={searchingAll}
                        isLoading={isLoading && data.length === 0}
                        hasError={hasError && data.length === 0}
                        isFiltered={isFiltered}
                        onResetFilters={resetFilters}
                        held={heldPrice !== null}
                        onRetry={onRetry}
                    />
                ) : (
                    <ProductTableBody
                        table={table}
                        columnCount={table.getVisibleLeafColumns().length}
                        metalHeadings={searchingAll}
                        isLoading={isLoading && data.length === 0}
                        hasError={hasError && data.length === 0}
                        isFiltered={isFiltered}
                        onResetFilters={resetFilters}
                        held={heldPrice !== null}
                        onRetry={onRetry}
                    />
                )}
                </Rows>

                {!features.redesign && (
                    <div className="flex shrink-0 items-center justify-between px-4">
                        <div className="text-muted-foreground hidden flex-1 text-sm lg:flex">
                            {table.getFilteredSelectedRowModel().rows.length} of{" "}
                            {table.getFilteredRowModel().rows.length} selected
                        </div>
                    </div>
                )}
            </TabsContent>
        </Tabs>
    )
}