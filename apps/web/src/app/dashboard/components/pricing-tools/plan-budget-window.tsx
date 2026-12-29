import * as React from "react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePortfolioBuilder, usePortfolioPL, usePortfolioScenario } from "@/hooks/use-portfolio-tools.hook"
import { addToList, lineToAddTo, takeOneFromList, type TradeLine } from "@/lib/trade-list"
import { defaultPercentFor } from "@/lib/trade-percent"
import { UNDERLINE_TAB } from "@/lib/underline-tabs"
import { cn } from "@/lib/utils"
import type { MetalType } from "@/lib/types"
import type { PortfolioStrategyResultDto } from "@goldilocks/shared-types"
import { usePricingSettings } from "../../context/pricing-settings-context"
import { usePricingTools, useTradeStore } from "../../context/pricing-tools-context"
import { useToolSpot } from "../../context/tool-spots-context"
import { formatMetalName, formatSpot } from "../../utils/formatters"
import { BuilderView, ProfitLossView, ScenarioView } from "./portfolio-tab"
import { tabThemeStyle } from "./tab-theme"

/**
 * v10: the Portfolio tools as a wider window, opened from the Quote. Nothing is read or worked out until it is first
 * opened; after that what was typed stays while it is closed.
 */
export function PlanBudgetWindow() {
    const { planOpen } = usePricingTools()
    const [used, setUsed] = React.useState(false)
    if (planOpen && !used) setUsed(true)
    return used ? <PlanBudget /> : null
}

// On a phone the window is the whole screen, and everything to tap in it is thumb-sized.
const PHONE =
    "max-[900px]:h-svh max-[900px]:max-h-svh max-[900px]:max-w-full max-[900px]:rounded-none max-[900px]:border-0 " +
    "max-[900px]:[&_button]:min-h-[44px] max-[900px]:[&_button]:min-w-[44px] max-[900px]:[&_input]:h-[44px]"

function PlanBudget() {
    const { planOpen, setPlanOpen, activeMetal } = usePricingTools()
    // Held here, above the window's contents, which are removed when it closes.
    const [part, setPart] = React.useState("builder")
    const builder = usePortfolioBuilder(activeMetal)
    const pl = usePortfolioPL(activeMetal)
    const scenario = usePortfolioScenario()
    const addPlan = useAddPlanToQuote(builder.products)
    // Options built for one metal are not shown, or added, under another.
    const shown = builder.resultsMetal === activeMetal ? builder : { ...builder, results: null }

    return (
        <Dialog open={planOpen} onOpenChange={setPlanOpen}>
            <DialogContent
                showCloseButton={false}
                className={cn("flex max-h-[90svh] flex-col gap-3 overflow-hidden p-4 text-sm sm:max-w-5xl", PHONE)}
                style={tabThemeStyle("invest")}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <DialogTitle>Plan a budget</DialogTitle>
                        <DialogDescription>{formatMetalName(activeMetal)}. Pick another metal card to plan for that one.</DialogDescription>
                    </div>
                    <DialogClose asChild>
                        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 cursor-pointer" aria-label="Close">
                            <X className="size-4" />
                        </Button>
                    </DialogClose>
                </div>

                <Tabs value={part} onValueChange={setPart} className="flex min-h-0 flex-1 flex-col gap-3">
                    <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-b bg-transparent p-0">
                        <TabsTrigger value="builder" className={cn(UNDERLINE_TAB, "flex-1")}>Builder</TabsTrigger>
                        <TabsTrigger value="pl" className={cn(UNDERLINE_TAB, "flex-1")}>Profit and loss</TabsTrigger>
                        <TabsTrigger value="scenario" className={cn(UNDERLINE_TAB, "flex-1")}>Scenario</TabsTrigger>
                    </TabsList>
                    {/* The padding keeps focus rings inside the scrolling box. */}
                    <div className="min-h-0 flex-1 overflow-y-auto p-1">
                        <TabsContent value="builder">
                            <BuilderView
                                metal={activeMetal}
                                builder={shown}
                                resultsClassName="grid items-start gap-4 lg:grid-cols-3"
                                resultAction={(result) => <AddPlan result={result} metal={activeMetal} onAdd={addPlan} />}
                            />
                        </TabsContent>
                        <TabsContent value="pl" className="mx-auto w-full max-w-md">
                            <ProfitLossView metal={activeMetal} pl={pl} />
                        </TabsContent>
                        <TabsContent value="scenario" className="mx-auto w-full max-w-md">
                            <ScenarioView metal={activeMetal} sc={scenario} />
                        </TabsContent>
                    </div>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}

/** The button under one option, with what the clerk should know before pressing it. */
function AddPlan({
    result,
    metal,
    onAdd,
}: {
    result: PortfolioStrategyResultDto
    metal: MetalType
    onAdd: (result: PortfolioStrategyResultDto, metal: MetalType) => void
}) {
    const { transactionType } = usePricingTools()
    const { items } = useTradeStore()
    const { getAdjustmentDelta } = usePricingSettings()
    const planSpot = useToolSpot("portfolio", metal).spot
    const quoteSpot = useToolSpot("trade", metal).spot
    const buyback = transactionType === "selling"
    const notes = [
        buyback && "The quote is on Buyback. Switch it to Price to add a plan.",
        !buyback && items.some((item) => item.productId !== null) && "Adds to what is already in the quote.",
        !buyback && quoteSpot !== null && planSpot !== quoteSpot && `The quote prices it at its own spot, ${formatSpot(metal, quoteSpot)}.`,
        !buyback && getAdjustmentDelta(metal, "sell") !== 0 && "The quote adds the market mode that is on.",
    ].filter(Boolean)

    return (
        <div className="mt-3 flex flex-col gap-1.5">
            <Button
                type="button"
                className="w-full cursor-pointer"
                aria-label={`Add to quote: ${result.strategy.name}`}
                disabled={buyback || !result.items.length}
                onClick={() => onAdd(result, metal)}
            >
                Add to quote
            </Button>
            {notes.length > 0 && <p className="text-muted-foreground text-[11px]">{notes.join(" ")}</p>}
        </div>
    )
}

/**
 * Puts one option's products and quantities into the quote, each at the product's own premium plus any market mode, as
 * every other "add to quote" does. Lines already there stay.
 */
function useAddPlanToQuote(products: ReturnType<typeof usePortfolioBuilder>["products"]) {
    const { setPlanOpen, setActiveTab, openTools } = usePricingTools()
    const { setItems, memory } = useTradeStore()
    const { getAdjustmentDelta } = usePricingSettings()

    return React.useCallback((result: PortfolioStrategyResultDto, metal: MetalType) => {
        const delta = getAdjustmentDelta(metal, "sell") * 100
        const lines: TradeLine[] = []
        for (const item of result.items) {
            const product = products.find((p) => p.name === item.product && p.weight === item.weight)
            if (!product) {
                toast.error("Couldn't add this plan to the quote. Press refresh and build it again.")
                return
            }
            lines.push({
                id: memory.current.nextItemId++,
                metal,
                productId: product.id,
                quantity: item.quantity,
                percent: defaultPercentFor(products, product.id, "buying", delta),
            })
        }

        // The lines this press changes, for the Undo.
        let changed: { id: number; quantity: number }[] = []
        setItems((current) => {
            changed = []
            return lines.reduce((list, line) => {
                const id = lineToAddTo(list, line)
                changed.push({ id, quantity: line.quantity })
                const had = list.find((l) => l.id === id && l.productId === line.productId)
                const next = addToList(list, line)
                return had ? next.map((l) => (l.id === id ? { ...l, quantity: had.quantity + line.quantity } : l)) : next
            }, current)
        })

        setPlanOpen(false)
        setActiveTab("trade")
        openTools()
        toast.success(`Added the ${result.strategy.name} plan to the quote`, {
            action: {
                label: "Undo",
                onClick: () =>
                    setItems((current) =>
                        changed.reduce((list, { id, quantity }) => {
                            for (let n = 0; n < quantity; n++) list = takeOneFromList(list, id)
                            return list
                        }, current),
                    ),
            },
        })
    }, [products, getAdjustmentDelta, memory, setItems, setPlanOpen, setActiveTab, openTools])
}
