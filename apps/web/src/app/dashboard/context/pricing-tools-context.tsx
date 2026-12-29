import * as React from "react"
import { features, preview } from "@/config/features"
import type { MetalType, Product } from "@/lib/types"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import type { TradeTransactionType } from "@goldilocks/shared-types"
import type { TradeList } from "@/lib/notebook-channel"
import type { PriceBasis } from "@/lib/trade-percent"
import type { TradeLine } from "@/lib/trade-list"
import type { ScrapLine } from "@/lib/scrap"
import type { DisplayProduct } from "../components/table/product-grouping"

/** Element id of the first quantity field in the Trade tab — the "jump to quantity" shortcut focuses it. */
export const TRADE_FIRST_QTY_ID = "trade-first-qty"

export type PricingToolTab = "product" | "trade" | "portfolio" | "calculators" | "settings"

// Scales with the viewport (384px on wide screens, down to a 260px floor). Shared with the Assistant panel, which takes this same slot.
export { RIGHT_PANEL_WIDTH as SIDE_PANEL_WIDTH } from "@/components/docked-panel"

interface PricingToolsContextValue {
    open: boolean
    activeTab: PricingToolTab
    activeMetal: MetalType
    selectedProduct: Product | null
    /** Product-table row-selection (the per-row toggle checkboxes), keyed by product id — owned here (not the table) so the Trade tab's cart and the table's checkboxes can both read AND write the same selection. */
    rowSelection: Record<string, boolean>
    /** Ids of the currently-selected rows, derived from `rowSelection` — the Trade tab uses this to build its cart. */
    selectedProductIds: number[]
    toggleOpen: () => void
    openTools: () => void
    setActiveTab: (tab: PricingToolTab) => void
    /** v10: the "Plan a budget" window, opened from the Quote. */
    planOpen: boolean
    setPlanOpen: (open: boolean) => void
    /** The market mode button's popup (v03), held here so the search box can open it. */
    marketModeOpen: boolean
    setMarketModeOpen: (open: boolean) => void
    setActiveMetal: (metal: MetalType) => void
    setRowSelection: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
    /** Unchecks one product's row-selection checkbox — used when a cart item tied to a selected row is removed from the Trade tab. */
    deselectProductId: (id: number) => void

    /** Switches the panel to the Product tab for a specific product row, opening it if closed. */
    openWithProduct: (product: Product) => void

    /** A product id the Trade tab should seed its cart with on its next render — set by openInTrade, consumed (and cleared) by useTradeTools once that metal's bootstrap data is loaded. */
    pendingTradeProductId: number | null
    /** Switches to the Trade tab for a specific product's metal, replacing that metal's lines with just this product — "Open in Trade" from the Product tab. */
    openInTrade: (product: Product) => void
    clearPendingTradeProduct: () => void

    /** Which side of the trade is being quoted — "buying" is Price (customer buys from us), "selling" is Buyback. Held here, not in the Trade tab, so the Price/Buyback shortcut works from anywhere. */
    transactionType: TradeTransactionType
    setTransactionType: (mode: TradeTransactionType) => void
    flipTransactionType: () => void
    /** The "+2%" button: every selling price is shown and copied with the card/cash fee. Off again after a reload. */
    cardFee: boolean
    setCardFee: React.Dispatch<React.SetStateAction<boolean>>
    /** Unticks every product row (the Trade list keeps whatever it already holds). */
    clearSelection: () => void
    /** The product table's current selection and visible columns, published by the table for the Trade tab's Easy Copy button. */
    tableCopySource: React.MutableRefObject<{ selectedProducts: DisplayProduct[]; products: DisplayProduct[]; visibleColumnIds: string[]; simple?: boolean } | null>
    /** Opens the Trade tab and puts the cursor in its first quantity field. */
    focusTradeQuantity: () => void
    /** What the Trade tool is quoting for the metal on screen, published by it for the notebook window. */
    tradeListRef: React.MutableRefObject<TradeList | null>
    /** A list sent back by the notebook ("Open in Trade tool"), waiting for the Trade tool to take it. */
    pendingTradeList: TradeList | null
    openTradeList: (list: TradeList) => void
    clearPendingTradeList: () => void
}

const PricingToolsContext = React.createContext<PricingToolsContextValue | null>(null)

export type CartItemState = TradeLine

interface TradeStore {
    /** The Trade tool's one list; each line carries its own metal. */
    items: CartItemState[]
    setItems: React.Dispatch<React.SetStateAction<CartItemState[]>>
    /** The quote's scrap lines (v05). They have no product, so they are kept apart from the items. */
    scrap: ScrapLine[]
    setScrap: React.Dispatch<React.SetStateAction<ScrapLine[]>>
    /** Bookkeeping that must survive the Trade tab remounting (the panel rebuilds between phone and desktop widths). */
    memory: React.MutableRefObject<{
        /** The default product has been put in the list once. */
        seeded: boolean
        /** The metal card the list last saw, so a switch can be told from a remount. */
        lastMetal?: MetalType
        nextItemId: number
        pricedOn: Partial<Record<MetalType, PriceBasis>>
        /** The table-row selection last copied into the list, per metal. */
        synced: Partial<Record<MetalType, string>>
    }>
}

// Its own context, so editing a quantity does not re-render the product table.
const TradeStoreContext = React.createContext<TradeStore | null>(null)

export function useTradeStore() {
    const store = React.useContext(TradeStoreContext)
    if (!store) throw new Error("useTradeStore must be used within a PricingToolsProvider")
    return store
}

/** Pricing tools panel state — open by default, toggled via a header button. */
export function PricingToolsProvider({ children }: { children: React.ReactNode }) {
    // Panel and card visibility are remembered per user; the rest is per-session.
    const [open, setOpen] = useUserPreference("tools-panel-open", !(features.redesign && window.matchMedia("(max-width: 900px)").matches))
    const [activeTab, setActiveTab] = React.useState<PricingToolTab>(preview.v10 ? "trade" : "product")
    const [activeMetal, setActiveMetal] = React.useState<MetalType>("GOLD")
    const [planOpen, setPlanOpen] = React.useState(false)
    const [marketModeOpen, setMarketModeOpen] = React.useState(false)
    const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null)
    const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>({})
    const [transactionType, setTransactionType] = React.useState<TradeTransactionType>("buying")
    const [cardFee, setCardFee] = React.useState(false)

    const selectedProductIds = React.useMemo(
        () => Object.keys(rowSelection).filter((id) => rowSelection[id]).map(Number),
        [rowSelection],
    )

    // Ticking a row means "I want to quote this" — bring the Trade tab up
    // instead of leaving the clerk to discover the cart. Fires only when the
    // selection grows, so unticking or Ctrl+Z never yanks the panel around.
    const previousSelectionCount = React.useRef(0)
    React.useEffect(() => {
        // v09: ticks are only for copying, the quote is filled by the rows' buttons.
        if (!preview.v09 && selectedProductIds.length > previousSelectionCount.current) {
            setActiveTab("trade")
            // On a phone the tools are a sheet over the table: opening it on the first tick would hide the rows still to be
            // ticked, so the quote bar at the bottom offers it instead.
            if (!(features.redesign && window.matchMedia("(max-width: 900px)").matches)) setOpen(true)
        }
        previousSelectionCount.current = selectedProductIds.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedProductIds.length])

    const tableCopySource = React.useRef<{ selectedProducts: DisplayProduct[]; products: DisplayProduct[]; visibleColumnIds: string[]; simple?: boolean } | null>(null)

    const clearSelection = React.useCallback(() => setRowSelection({}), [])
    const flipTransactionType = React.useCallback(
        () => setTransactionType((t) => (t === "buying" ? "selling" : "buying")),
        [],
    )

    const focusTradeQuantity = React.useCallback(() => {
        setActiveTab("trade")
        setOpen(true)
        // The tab body mounts on the next render, so poll briefly for the field.
        let attempts = 0
        const tryFocus = () => {
            const el = document.getElementById(TRADE_FIRST_QTY_ID) as HTMLInputElement | null
            if (el) {
                el.focus()
                el.select()
            } else if (attempts++ < 15) {
                setTimeout(tryFocus, 60)
            }
        }
        setTimeout(tryFocus, 0)
    }, [])

    const deselectProductId = React.useCallback((id: number) => {
        setRowSelection((prev) => {
            const key = String(id)
            if (!prev[key]) return prev
            const next = { ...prev }
            delete next[key]
            return next
        })
    }, [])

    const toggleOpen = React.useCallback(() => setOpen((o) => !o), [])
    const openTools = React.useCallback(() => setOpen(true), [])

    const openWithProduct = React.useCallback((product: Product) => {
        setSelectedProduct(product)
        setActiveMetal(product.metalType)
        // v10 has no Product tab; the facts are in the row detail.
        setActiveTab(preview.v10 ? "trade" : "product")
        setOpen(true)
    }, [])

    const [pendingTradeProductId, setPendingTradeProductId] = React.useState<number | null>(null)

    const openInTrade = React.useCallback((product: Product) => {
        setActiveMetal(product.metalType)
        setPendingTradeProductId(product.id)
        setActiveTab("trade")
        setOpen(true)
    }, [])

    const clearPendingTradeProduct = React.useCallback(() => setPendingTradeProductId(null), [])

    const tradeListRef = React.useRef<TradeList | null>(null)
    const [pendingTradeList, setPendingTradeList] = React.useState<TradeList | null>(null)

    const openTradeList = React.useCallback((list: TradeList) => {
        // Ticked table rows would replace the opened list, so they are unticked first.
        setRowSelection({})
        setActiveMetal(list.metal)
        setTransactionType(list.side)
        // A buyback list says nothing about the fee, so the button is left as it was.
        if (list.side === "buying") setCardFee(Boolean(list.cardFee))
        setPendingTradeList(list)
        setActiveTab("trade")
        setOpen(true)
    }, [setOpen])

    const clearPendingTradeList = React.useCallback(() => setPendingTradeList(null), [])

    // A list still waiting for its products is dropped once the user moves to another side or metal.
    React.useEffect(() => {
        if (pendingTradeList && (pendingTradeList.metal !== activeMetal || pendingTradeList.side !== transactionType)) {
            setPendingTradeList(null)
        }
    }, [pendingTradeList, activeMetal, transactionType])

    const [items, setItems] = React.useState<CartItemState[]>([])
    const [scrap, setScrap] = React.useState<ScrapLine[]>([])
    const memory = React.useRef<TradeStore["memory"]["current"]>({ seeded: false, nextItemId: 1, pricedOn: {}, synced: {} })
    const tradeStore = React.useMemo(() => ({ items, setItems, scrap, setScrap, memory }), [items, scrap])

    const value = React.useMemo<PricingToolsContextValue>(
        () => ({
            open,
            activeTab,
            activeMetal,
            selectedProduct,
            rowSelection,
            selectedProductIds,
            toggleOpen,
            openTools,
            setActiveTab,
            planOpen,
            setPlanOpen,
            marketModeOpen,
            setMarketModeOpen,
            setActiveMetal,
            setRowSelection,
            deselectProductId,
            openWithProduct,
            pendingTradeProductId,
            openInTrade,
            clearPendingTradeProduct,
            transactionType,
            setTransactionType,
            flipTransactionType,
            clearSelection,
            cardFee,
            setCardFee,
            focusTradeQuantity,
            tableCopySource,
            tradeListRef,
            pendingTradeList,
            openTradeList,
            clearPendingTradeList,
        }),
        [
            open, activeTab, planOpen, marketModeOpen, activeMetal, selectedProduct, rowSelection, selectedProductIds,
            toggleOpen, openTools, deselectProductId, openWithProduct,
            pendingTradeProductId, openInTrade, clearPendingTradeProduct,
            transactionType, flipTransactionType, clearSelection, cardFee, focusTradeQuantity,
            pendingTradeList, openTradeList, clearPendingTradeList,
        ],
    )

    return (
        <PricingToolsContext.Provider value={value}>
            <TradeStoreContext.Provider value={tradeStore}>{children}</TradeStoreContext.Provider>
        </PricingToolsContext.Provider>
    )
}

export function usePricingTools() {
    const ctx = React.useContext(PricingToolsContext)
    if (!ctx) {
        throw new Error("usePricingTools must be used within a PricingToolsProvider")
    }
    return ctx
}
