import * as React from "react"
import {
    type ColumnFiltersState, type Row, type SortingState, type VisibilityState,
    getCoreRowModel, getFacetedRowModel, getFacetedUniqueValues,
    getFilteredRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table"
import { productSearch } from "@goldilocks/shared-types"
import type { Product } from "@/lib/types"
import { useAuth } from "@/contexts/auth-context"
import { useLocalStorageState } from "@/hooks/use-local-storage-state.hook"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { preview } from "@/config/features"
import { METAL_TABS, MetalTabValue } from "@/app/dashboard/components/table/metal-tabs"
import { buildDisplayProducts, isVariantProduct, type DisplayProduct } from "@/app/dashboard/components/table/product-grouping"
import {productColumns, quoteColumn} from "@/app/dashboard/components/table/product-columns.tsx";

const SIMPLE_HIDDEN: VisibilityState = { marketValue: false, spreadSell: false, spreadBuy: false, priceSellVatExcl: false, weight: false }

const SECTION_SORT = { id: "productType", desc: false } as const
const FAVOURITE_SORT = { id: "favourite", desc: false } as const
/** Sorts the app applies itself, ahead of the person's own: never stored, never shown in a header. */
/** v01: a search lists every metal, so the metal is then the first section, in the order of the metal cards. */
const METAL_SORT = { id: "metalType", desc: false } as const
const FIXED_SORT_IDS: string[] = [METAL_SORT.id, SECTION_SORT.id, FAVOURITE_SORT.id]
const metalRank = (p: DisplayProduct) => METAL_TABS.findIndex((t) => t.metalType === p.metalType)

function filterByMetalTab(data: DisplayProduct[], tab: MetalTabValue): DisplayProduct[] {
    const metalType = METAL_TABS.find((t) => t.value === tab)?.metalType
    return metalType ? data.filter((p) => p.metalType === metalType) : data
}

/**
 * Global search - matches name or SKU, independent of which columns are currently visible. Variants (US Eagle small
 * coins, CombiBar and PAMP bars) stay out of the table until a search matches them.
 */
function filterBySearch(data: DisplayProduct[], search: string): DisplayProduct[] {
    const term = search.trim().toLowerCase()
    if (!term) return data.filter((p) => !isVariantProduct(p))
    return data.filter((p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term))
}

/** v01: the forgiving search over every metal. Variants show here because they match. */
function searchAllMetals(data: DisplayProduct[], search: string): DisplayProduct[] {
    const matches = productSearch(search)
    return data.filter((p) => matches({ name: p.name, sku: p.sku, metalType: p.metalType, category: p.productType }))
}

export function useProductTable(
    initialData: Product[],
    rowSelection: Record<string, boolean>,
    setRowSelection: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
    initialTab: MetalTabValue = "gold",
    /** v08: only Product, Price and Buyback, plus the tick (and the menu for admins). */
    simple = false,
) {
    const { user, isAdmin } = useAuth()
    // Sort/filter/search state is persisted per user, not per session - a
    // "budget only" filter or a "Premium" sort should still be there
    // tomorrow. Keyed by user id so switching accounts on the same browser
    // doesn't leak one user's filters into another's.
    const storagePrefix = `product-table:${user?.id ?? "anon"}`

    const [data, setData] = React.useState<Product[]>(initialData)
    // Market Value and Weight are reference columns, not quoting ones - hidden
    // by default, still available from "Customize Columns".
    const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
        metalType: false,
        productType: false,
        priceBucket: false,
        favourite: false,
        marketValue: false,
        weight: false,
    })
    const [columnFilters, setColumnFilters] = useLocalStorageState<ColumnFiltersState>(`${storagePrefix}:filters`, [])
    const [sorting, setSorting] = useLocalStorageState<SortingState>(`${storagePrefix}:sorting`, [])

    // Bars / Coins / Bonded are sorted as independent sections: the section
    // is always the first sort key, so a Price sort gives every bar in price
    // order, then every coin in price order - never the two interleaved.
    // TanStack's sort is stable, so with no user sort the original
    // buildDisplayProducts order inside each section is kept. The section key
    // is added here and stripped on write, so it never reaches storage or
    // the column headers' own sort indicators.
    const onSortingChange = React.useCallback<React.Dispatch<React.SetStateAction<SortingState>>>(
        (updater) => {
            setSorting((prev) => {
                const next = typeof updater === "function" ? updater([SECTION_SORT, FAVOURITE_SORT, ...prev]) : updater
                return next.filter((s) => !FIXED_SORT_IDS.includes(s.id))
            })
        },
        [setSorting],
    )
    // v02: every visit starts with an empty search; one saved earlier is left where it is and not read. Filters stay saved.
    const savedSearch = useLocalStorageState<string>(`${storagePrefix}:search`, "")
    const visitSearch = React.useState("")
    const [search, setSearch] = preview.v02 ? visitSearch : savedSearch
    const [selectedTab, setSelectedTab] = React.useState<MetalTabValue>(initialTab)
    const searchingAll = preview.v01 && search.trim().length > 0
    const tableSorting = React.useMemo<SortingState>(
        () => [
            ...(searchingAll ? [METAL_SORT] : []),
            SECTION_SORT,
            FAVOURITE_SORT,
            ...sorting.filter((s) => !FIXED_SORT_IDS.includes(s.id)),
        ],
        [searchingAll, sorting],
    )

    React.useEffect(() => {
        if (initialData?.length) setData(initialData)
    }, [initialData])

    // Bars (by weight) then coins (reverse weight) - see product-grouping.ts.
    // Favourites are kept per person on this browser, like the sort and filters.
    const [favouriteIds, setFavouriteIds] = useUserPreference<number[]>("favourite-products", [])
    const toggleFavourite = React.useCallback(
        (id: number) => setFavouriteIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id])),
        [setFavouriteIds],
    )
    const displayProducts = React.useMemo(
        () => buildDisplayProducts(data).map((p) => ({ ...p, favourite: favouriteIds.includes(p.id) })),
        [data, favouriteIds],
    )

    const filteredData = React.useMemo(
        () =>
            searchingAll
                ? searchAllMetals(displayProducts, search)
                : filterBySearch(filterByMetalTab(displayProducts, selectedTab), search),
        [displayProducts, selectedTab, search, searchingAll],
    )

    // Gold is VAT-exempt as investment metal (see the Calculators tab's VAT
    // panel), so "Price ex. VAT" would just repeat the Price for every gold
    // row - the column is dropped entirely for gold rather than merely
    // hidden, so it also can't be re-enabled via "Customize Columns".
    // A mixed list (v01 search) keeps the column as soon as one product in it is not gold.
    const goldOnly = searchingAll ? filteredData.every((p) => p.metalType === "GOLD") : selectedTab === "gold"
    const columns = React.useMemo(() => {
        const offered = goldOnly ? productColumns.filter((c) => c.id !== "priceSellVatExcl") : productColumns
        // v09: the button sits before the admin's menu, which stays last.
        const shown = preview.v09 ? offered.flatMap((c) => (c.id === "actions" ? [quoteColumn, c] : [c])) : offered
        if (!searchingAll) return shown
        return shown.map((c) =>
            "accessorKey" in c && c.accessorKey === "metalType"
                ? { ...c, sortingFn: (a: Row<DisplayProduct>, b: Row<DisplayProduct>) => metalRank(a.original) - metalRank(b.original) }
                : c,
        )
    }, [goldOnly, searchingAll])

    const table = useReactTable({
        data: filteredData,
        columns,
        meta: { toggleFavourite },
        state: {
            sorting: tableSorting,
            // Laid over the person's own column choice, which is back as it was on Detailed.
            columnVisibility: simple
                ? { ...columnVisibility, ...SIMPLE_HIDDEN, actions: isAdmin, ...(preview.v09 && { select: false }) }
                : columnVisibility,
            rowSelection,
            columnFilters,
        },
        getRowId: (row) => row.id.toString(),
        enableRowSelection: true,
        onRowSelectionChange: setRowSelection,
        onSortingChange,
        onColumnFiltersChange: setColumnFilters,
        onColumnVisibilityChange: setColumnVisibility,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFacetedRowModel: getFacetedRowModel(),
        getFacetedUniqueValues: getFacetedUniqueValues(),
    })

    // The rows currently checked via the per-row toggle, in current sort/
    // filter order - exposed separately (rather than making callers dig
    // through TanStack's row model) so the Trade tab and the "Copy" button
    // can both use them directly.
    const selectedProducts = React.useMemo(
        () => table.getFilteredSelectedRowModel().rows.map((row) => row.original),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [table, rowSelection, sorting, columnFilters, filteredData],
    )

    // The products on this metal with no search or filter: what "Show all" brings back.
    const unfilteredIds = React.useMemo(
        () => new Set(filterBySearch(filterByMetalTab(displayProducts, selectedTab), "").map((p) => p.id)),
        [displayProducts, selectedTab],
    )

    const isFiltered = columnFilters.length > 0 || search.trim().length > 0
    const resetFilters = React.useCallback(() => {
        setColumnFilters([])
        setSearch("")
    }, [setColumnFilters, setSearch])

    return { table, selectedTab, setSelectedTab, displayProducts, selectedProducts, search, setSearch, isFiltered, resetFilters, unfilteredIds, searchingAll }
}
