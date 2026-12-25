import * as React from "react"
import {
    type ColumnFiltersState, type SortingState, type VisibilityState,
    getCoreRowModel, getFacetedRowModel, getFacetedUniqueValues,
    getFilteredRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table"
import type { Product } from "@/lib/types"
import { useAuth } from "@/contexts/auth-context"
import { useLocalStorageState } from "@/hooks/use-local-storage-state.hook"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { preview } from "@/config/features"
import { METAL_TABS, MetalTabValue } from "@/app/dashboard/components/table/metal-tabs"
import { buildDisplayProducts, isVariantProduct, type DisplayProduct } from "@/app/dashboard/components/table/product-grouping"
import {productColumns} from "@/app/dashboard/components/table/product-columns.tsx";

const SECTION_SORT = { id: "productType", desc: false } as const
const FAVOURITE_SORT = { id: "favourite", desc: false } as const
/** Sorts the app applies itself, ahead of the person's own: never stored, never shown in a header. */
const FIXED_SORT_IDS: string[] = [SECTION_SORT.id, FAVOURITE_SORT.id]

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

export function useProductTable(
    initialData: Product[],
    rowSelection: Record<string, boolean>,
    setRowSelection: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
    initialTab: MetalTabValue = "gold",
) {
    const { user } = useAuth()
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
    const tableSorting = React.useMemo<SortingState>(
        () => [SECTION_SORT, FAVOURITE_SORT, ...sorting.filter((s) => !FIXED_SORT_IDS.includes(s.id))],
        [sorting],
    )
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
        () => filterBySearch(filterByMetalTab(displayProducts, selectedTab), search),
        [displayProducts, selectedTab, search],
    )

    // Gold is VAT-exempt as investment metal (see the Calculators tab's VAT
    // panel), so "Price ex. VAT" would just repeat the Price for every gold
    // row - the column is dropped entirely for gold rather than merely
    // hidden, so it also can't be re-enabled via "Customize Columns".
    const columns = React.useMemo(
        () => (selectedTab === "gold" ? productColumns.filter((c) => c.id !== "priceSellVatExcl") : productColumns),
        [selectedTab],
    )

    const table = useReactTable({
        data: filteredData,
        columns,
        meta: { toggleFavourite },
        state: { sorting: tableSorting, columnVisibility, rowSelection, columnFilters },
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
    const unfilteredCount = React.useMemo(
        () => filterBySearch(filterByMetalTab(displayProducts, selectedTab), "").length,
        [displayProducts, selectedTab],
    )

    const isFiltered = columnFilters.length > 0 || search.trim().length > 0
    const resetFilters = React.useCallback(() => {
        setColumnFilters([])
        setSearch("")
    }, [setColumnFilters, setSearch])

    return { table, selectedTab, setSelectedTab, displayProducts, selectedProducts, search, setSearch, isFiltered, resetFilters, unfilteredCount }
}
