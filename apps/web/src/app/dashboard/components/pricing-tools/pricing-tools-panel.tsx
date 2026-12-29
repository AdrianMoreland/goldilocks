import { useEffect, useRef } from "react"
import { Settings } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { useAssistantDock } from "@/contexts/docks-context"
import { usePricingTools, type PricingToolTab, SIDE_PANEL_WIDTH as PANEL_WIDTH } from "../../context/pricing-tools-context"
import { ProductTab } from "./product-tab"
import { TradeTab } from "./trade-tab"
import { PortfolioTab } from "./portfolio-tab"
import { PlanBudgetWindow } from "./plan-budget-window"
import { SettingsTab } from "./settings-tab"
import { CalculatorsTab } from "./calculators-tab"
import { useGoneEntries } from "./use-gone-entries"
import { cn } from "@/lib/utils"
import { formatMetalName } from "../../utils/formatters"
import { features, preview } from "@/config/features"
import { useMediaQuery } from "@/hooks/use-media-query.hook"
import { UNDERLINE_TAB } from "@/lib/underline-tabs"
import { serveNotebook } from "@/lib/notebook-channel"

// Settings isn't one of the row's tabs — it's a distinct "configure this
// panel" action rather than a workflow tab, so it gets its own icon button
// at the top of the panel instead of competing for space in the tab row.
const TABS: { value: PricingToolTab; label: string }[] = [
    { value: "product", label: "Product" },
    { value: "trade", label: "Trade" },
    { value: "portfolio", label: "Portfolio" },
    { value: "calculators", label: "Calculators" },
]

/**
 * v10: Trade is the daily job, so it leads the row as "Quote". The id stays "trade" for shortcuts and the notebook.
 * There is no Product tab: its facts are in the table's row detail. There is no Portfolio tab either: the Quote opens it
 * as the "Plan a budget" window. The Calculators tab and the cog go too where they have a new home (useGoneEntries).
 */
function panelTabs(noCalculators: boolean) {
    if (!preview.v10) return TABS
    const rest = TABS.filter((tab) => tab.value !== "trade" && tab.value !== "product" && tab.value !== "portfolio")
    return [{ value: "trade" as const, label: "Quote" }, ...rest.filter((tab) => !(tab.value === "calculators" && noCalculators))]
}

/** The open tab, or the Quote when the open one has just been taken away (permissions arriving late). */
function useShownTab(activeTab: PricingToolTab, gone: ReturnType<typeof useGoneEntries>): PricingToolTab {
    const hidden = (activeTab === "calculators" && gone.calculators) || (activeTab === "settings" && gone.settings)
    return hidden ? "trade" : activeTab
}

/** Where the cog goes back to. */
const homeTab = (): PricingToolTab => (preview.v10 ? "trade" : "product")

/** Answers the notebook window while the dashboard is open. */
function useNotebookBridge() {
    const { tradeListRef, openTradeList } = usePricingTools()
    const lastUsedAt = useRef(0)

    useEffect(() => {
        const touch = () => {
            lastUsedAt.current = Date.now()
        }
        if (document.hasFocus()) touch()
        const events = ["focus", "pointerdown", "keydown"] as const
        events.forEach((event) => window.addEventListener(event, touch))
        const stop = serveNotebook({
            lastUsedAt: () => lastUsedAt.current,
            getTradeList: () => tradeListRef.current,
            openTradeList,
        })
        return () => {
            events.forEach((event) => window.removeEventListener(event, touch))
            stop()
        }
    }, [tradeListRef, openTradeList])
}

/**
 * The Trade tab is always mounted (hidden while another tab shows), so its lists survive a visit elsewhere and the
 * notebook gets the list even before the tab has been opened.
 */
function TradeTabContent({ className }: { className?: string }) {
    return (
        <TabsContent value="trade" forceMount className={cn("data-[state=inactive]:hidden", className)}>
            <TradeTab />
        </TabsContent>
    )
}

/**
 * Pricing tools panel — fills the full (fixed) viewport height alongside the
 * dashboard, with its own body scrolling independently. Toggled via the
 * header button; the panel's own inner width never changes with the toggle
 * or the active tab, only the outer box's width (clipped via
 * overflow-hidden) does.
 */
export function PricingToolsPanel() {
    const { open, toggleOpen, activeTab, setActiveTab, activeMetal, selectedProduct } = usePricingTools()
    // The assistant takes this panel's slot while it is open; the tools' own open/closed choice is kept for when it closes.
    const assistantOpen = useAssistantDock().open
    const phone = useMediaQuery("(max-width: 900px)")
    useNotebookBridge()
    const gone = useGoneEntries()
    const shownTab = useShownTab(activeTab, gone)
    // Outside the panel, which is rebuilt between phone and desktop widths, so what was typed in the window stays.
    const planWindow = preview.v10 && <PlanBudgetWindow />

    if (features.redesign) {
        return (
            <>
                <RedesignedPanel phone={phone} shown={open && !assistantOpen} onClose={toggleOpen} activeTab={shownTab} onTab={setActiveTab} gone={gone} />
                {planWindow}
            </>
        )
    }

    return (
        <>
        <div
            className="h-full shrink-0 overflow-hidden border-l bg-card transition-[width] duration-200 ease-in-out"
            style={{ width: open && !assistantOpen ? PANEL_WIDTH : 0 }}
            inert={!open || assistantOpen}
        >
            <div className="flex h-full flex-col" style={{ width: PANEL_WIDTH }}>
                <div className="flex items-start justify-between gap-2 border-b p-4">
                    <div>
                        <div className="type-h4">{selectedProduct ? selectedProduct.name : "Pricing Tools"}</div>
                        <div className="type-muted text-muted-foreground">{formatMetalName(activeMetal)}</div>
                    </div>
                    {!gone.settings && (
                        <Button
                            type="button"
                            variant={shownTab === "settings" ? "default" : "outline"}
                            size="icon"
                            className={cn("size-8 shrink-0 cursor-pointer", shownTab === "settings" && "bg-foreground text-background")}
                            title="Settings"
                            aria-label="Settings"
                            aria-pressed={shownTab === "settings"}
                            onClick={() => setActiveTab(shownTab === "settings" ? homeTab() : "settings")}
                        >
                            <Settings className="size-4" />
                        </Button>
                    )}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto py-4">
                    <Tabs value={shownTab} onValueChange={(value) => setActiveTab(value as PricingToolTab)}>
                        <TabsList className="mx-4 h-auto w-[calc(100%-2rem)] flex-wrap justify-start gap-1 bg-transparent p-0">
                            {panelTabs(gone.calculators).map((tab) => (
                                <TabsTrigger
                                    key={tab.value}
                                    value={tab.value}
                                    className="bg-muted flex-none cursor-pointer px-2.5 py-1 text-xs"
                                >
                                    {tab.label}
                                </TabsTrigger>
                            ))}
                        </TabsList>

                        {!preview.v10 && (
                            <TabsContent value="product" className="pt-4">
                                <ProductTab />
                            </TabsContent>
                        )}
                        <TradeTabContent className="pt-4" />
                        {!preview.v10 && (
                            <TabsContent value="portfolio" className="pt-4">
                                <PortfolioTab />
                            </TabsContent>
                        )}
                        {!gone.calculators && (
                            <TabsContent value="calculators" className="pt-4">
                                <CalculatorsTab />
                            </TabsContent>
                        )}
                        {!gone.settings && (
                            <TabsContent value="settings" className="pt-4">
                                <SettingsTab />
                            </TabsContent>
                        )}
                    </Tabs>
                </div>
            </div>
        </div>
        {planWindow}
        </>
    )
}


/**
 * The tools panel as the prototype draws it: the settings cog and underline tabs share one row (the old title block is gone, the
 * product's name is in the Product tab, or its table row with v10), and on a phone the panel is a bottom sheet with a grab handle and a scrim instead of a
 * column that squeezes the table.
 */
function RedesignedPanel({
    phone,
    shown,
    onClose,
    activeTab,
    onTab,
    gone,
}: {
    phone: boolean
    shown: boolean
    onClose: () => void
    activeTab: PricingToolTab
    onTab: (tab: PricingToolTab) => void
    gone: ReturnType<typeof useGoneEntries>
}) {
    const body = (
        <Tabs value={activeTab} onValueChange={(value) => onTab(value as PricingToolTab)} className="flex min-h-0 flex-1 flex-col gap-0">
            <div className="flex items-center gap-2 px-3 pt-3">
                {!gone.settings && (
                    <Button
                        type="button"
                        variant={activeTab === "settings" ? "default" : "outline"}
                        size="icon"
                        className={cn("size-8 shrink-0 cursor-pointer", activeTab === "settings" && "bg-foreground text-background", preview.v10 && "max-[900px]:size-[44px]")}
                        title="Settings"
                        aria-label="Settings"
                        aria-pressed={activeTab === "settings"}
                        onClick={() => onTab(activeTab === "settings" ? homeTab() : "settings")}
                    >
                        <Settings className="size-4" />
                    </Button>
                )}
                <TabsList className="h-auto min-w-0 flex-1 justify-start gap-1 overflow-x-auto rounded-none border-b bg-transparent p-0">
                    {panelTabs(gone.calculators).map((tab) => (
                        <TabsTrigger key={tab.value} value={tab.value} className={cn(UNDERLINE_TAB, "flex-1", preview.v10 && "max-[900px]:min-h-[44px]")}>
                            {tab.label}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-4">
                {!preview.v10 && <TabsContent value="product"><ProductTab /></TabsContent>}
                <TradeTabContent />
                {!preview.v10 && <TabsContent value="portfolio"><PortfolioTab /></TabsContent>}
                {!gone.calculators && <TabsContent value="calculators"><CalculatorsTab /></TabsContent>}
                {!gone.settings && <TabsContent value="settings"><SettingsTab /></TabsContent>}
            </div>
        </Tabs>
    )

    if (phone) {
        return (
            <>
                {/* z-49: above the page header (40) and the quote bar (48), under every menu, dialog and tooltip (50), which portal
                    to the body and must open on top of the sheet - at 55 they opened behind it and could not be tapped. */}
                {shown && <div aria-hidden className="fixed inset-0 z-[49] bg-black/40" onClick={onClose} />}
                <div
                    role="dialog"
                    aria-label="Pricing tools"
                    inert={!shown}
                    className={cn(
                        "bg-card fixed inset-x-0 bottom-0 z-[49] flex h-[88svh] flex-col rounded-t-[18px] border border-b-0 shadow-2xl transition-[transform,visibility] duration-200",
                        shown ? "translate-y-0" : "invisible translate-y-full",
                    )}
                >
                    <div aria-hidden className="bg-muted-foreground/30 mx-auto mt-2 h-1 w-10 shrink-0 rounded-full" />
                    {body}
                </div>
            </>
        )
    }

    return (
        <div
            className="h-full shrink-0 overflow-hidden border-l bg-card transition-[width] duration-200 ease-in-out"
            style={{ width: shown ? PANEL_WIDTH : 0 }}
            inert={!shown}
        >
            <div className="flex h-full flex-col" style={{ width: PANEL_WIDTH }}>
                {body}
            </div>
        </div>
    )
}
