import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { GRAMS_PER_TROY_OUNCE, MELT_CATEGORIES, type MeltCategoryKey } from "@goldilocks/shared-types"
import { CgtPanel, VatPanel, WeightConverter } from "@/app/dashboard/components/pricing-tools/calculators-tab"
import { PercentageCalculator } from "@/app/dashboard/components/pricing-tools/percentage-calculator"
import { tabThemeStyle } from "@/app/dashboard/components/pricing-tools/tab-theme"
import { ErrorBanner, FieldLabel, ResultHighlight, SectionLabel } from "@/app/dashboard/components/pricing-tools/tab-widgets"
import { describeApiError } from "@/app/dashboard/utils/describe-error"
import { formatEuro, formatMetalName, formatPrice, formatSpot } from "@/app/dashboard/utils/formatters"
import { useTradeApi } from "@/api/trade.api"
import { NumberInput } from "@/components/number-input"
import { CountTabs } from "@/components/ui/count-tabs"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/contexts/auth-context"
import { useMarketData } from "@/hooks/use-market-data.hook"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { MELT_CATEGORY_OPTIONS } from "@/hooks/use-trade-tools.hook"
import { OPEN_CALCULATOR_EVENT } from "@/lib/calculator-window"
import { queryKeys } from "@/lib/query-keys"
import { readSpotOverrides } from "@/lib/spot-overrides"

type CalculatorId = "percentage" | "weight" | "vat" | "cgt" | "melt"

const CALCULATORS: { value: CalculatorId; label: string }[] = [
    { value: "percentage", label: "Percentage" },
    { value: "weight", label: "Weight" },
    { value: "vat", label: "VAT" },
    { value: "cgt", label: "CGT" },
    { value: "melt", label: "Melt" },
]

// Thumb-sized targets in the phone layout. Pixels, not spacing steps: the theme's spacing unit is compact.
const PHONE_TARGETS =
    "max-[900px]:[&_button]:min-h-[44px] max-[900px]:[&_button]:min-w-[44px] max-[900px]:[&_input]:min-h-[44px]"

/** The calculators, in a window any page can open (`preview.v04`): from the header or from Ctrl+K. */
export function CalculatorWindow() {
    const [open, setOpen] = React.useState(false)

    React.useEffect(() => {
        const show = () => setOpen(true)
        window.addEventListener(OPEN_CALCULATOR_EVENT, show)
        return () => window.removeEventListener(OPEN_CALCULATOR_EVENT, show)
    }, [])

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className={`max-h-[90dvh] grid-cols-[minmax(0,1fr)] content-start overflow-y-auto sm:max-w-md ${PHONE_TARGETS}`}>
                <DialogHeader>
                    <DialogTitle>Calculators</DialogTitle>
                    <DialogDescription className="sr-only">Percentage, weight, VAT, CGT and melt calculators.</DialogDescription>
                </DialogHeader>
                <Calculators />
            </DialogContent>
        </Dialog>
    )
}

/** Mounted only while the window is open, so a closed window asks the server for nothing. */
function Calculators() {
    const [last, setLast] = useUserPreference<CalculatorId>("calculator-last", "percentage")
    const current = CALCULATORS.some((c) => c.value === last) ? last : "percentage"

    return (
        <div className="flex min-w-0 flex-col gap-4 text-sm" style={tabThemeStyle("calc")}>
            <CountTabs aria-label="Calculator" value={current} onValueChange={(v) => setLast(v as CalculatorId)} items={CALCULATORS} />
            {current === "percentage" && <PercentageCalculator />}
            {current === "weight" && <WeightConverter />}
            {current === "vat" && <VatPanel />}
            {current === "cgt" && <CgtPanel />}
            {current === "melt" && <MeltCalculator />}
        </div>
    )
}

const DEBOUNCE_MS = 150
const MELT_REFRESH_MS = 60_000

/**
 * The Trade tool's melt sum, asked of the same API. It sends the spot the metal's card shows, as the Trade tool does
 * until a spot is typed there: the frozen one if there is one, otherwise the live price. No price is held here.
 */
function MeltCalculator() {
    const api = useTradeApi()
    const { user } = useAuth()
    const [unit, setUnit] = useUserPreference<"g" | "oz">("melt-weight-unit", "g")
    const [category, setCategory] = React.useState<MeltCategoryKey>("24ct")
    const [weight, setWeight] = React.useState(GRAMS_PER_TROY_OUNCE)
    const [asked, setAsked] = React.useState({ category, weight })

    React.useEffect(() => {
        const handle = setTimeout(() => setAsked({ category, weight }), DEBOUNCE_MS)
        return () => clearTimeout(handle)
    }, [category, weight])

    const market = useMarketData({ quiet: true, silentErrors: true })
    const metal = MELT_CATEGORIES[category].metal
    const frozen = readSpotOverrides(user?.id)?.[metal]
    const cardSpot = frozen ?? market.spotPrices.find((p) => p.metalType === metal)?.priceEur
    // Asking before the first prices arrive would quote from a spot the card may not show.
    const ready = frozen !== undefined || market.spotPrices.length > 0 || !market.loading
    // Nothing is asked, or shown, while the question on screen is still settling.
    const settled = asked.category === category && asked.weight === weight
    const payload = ready && settled && weight > 0 ? { category, weight, customSpot: cardSpot && cardSpot > 0 ? cardSpot : undefined } : null
    const query = useQuery({
        queryKey: queryKeys.trade.melt(payload),
        queryFn: () => api.calculateMelt(payload!),
        enabled: payload !== null,
        // A price from an earlier opening must not be shown as today's.
        gcTime: 0,
        refetchInterval: MELT_REFRESH_MS,
    })
    const result = payload ? query.data : undefined
    const error = query.error ? describeApiError(query.error, "calculate the melt value") : null
    const inOunces = unit === "oz"

    return (
        // We are buying, so it wears the Buyback colour, as it does in the Trade tool.
        <div className="flex flex-col gap-4" style={tabThemeStyle("buyback")}>
            <div className="bg-card flex flex-col gap-2.5 rounded-3xl border p-3.5">
                <div className="flex items-center justify-between gap-2">
                    <FieldLabel>{inOunces ? "Weight (oz t)" : "Weight (g)"}</FieldLabel>
                    <div className="bg-muted flex items-center gap-1 rounded-full p-1" role="group" aria-label="Weight unit">
                        {(["g", "oz"] as const).map((option) => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => setUnit(option)}
                                aria-pressed={option === unit}
                                aria-label={option === "g" ? "Grams" : "Troy ounces"}
                                className={`h-[36px] min-w-[44px] cursor-pointer rounded-full px-3 text-xs font-bold ${option === unit ? "bg-[var(--tab-accent)] text-[var(--tab-accent-on)]" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                {option}
                            </button>
                        ))}
                    </div>
                </div>
                <NumberInput
                    step={inOunces ? "0.01" : "0.1"}
                    value={weight}
                    onValueChange={setWeight}
                    scale={inOunces ? 1 / GRAMS_PER_TROY_OUNCE : 1}
                    decimals={inOunces ? 4 : 2}
                    aria-label={inOunces ? "Weight in troy ounces" : "Weight in grams"}
                />

                <FieldLabel>Category</FieldLabel>
                <Select value={category} onValueChange={(v) => setCategory(v as MeltCategoryKey)}>
                    <SelectTrigger className="w-full cursor-pointer" aria-label="Melt category">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {MELT_CATEGORY_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                                {option}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {error && <ErrorBanner message={error.message} next={error.next} />}

            <div className="flex flex-col gap-2">
                <SectionLabel>RESULTS</SectionLabel>
                <div className="flex items-center justify-between gap-2">
                    <span>
                        {formatMetalName(metal)} spot{frozen ? " (card frozen)" : ""}
                    </span>
                    <span className="font-medium tabular-nums">{result ? `${formatSpot(result.metal, result.spot)}/oz` : "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                    <span>Spot per gram</span>
                    <span className="font-medium tabular-nums">{formatEuro(result?.spotPerGram)}</span>
                </div>
                <div className="flex items-center justify-between">
                    <span>Market value</span>
                    <span className="font-medium tabular-nums">{formatEuro(result && result.spotPerGram * result.weight)}</span>
                </div>
                <ResultHighlight label="Estimated payout" value={formatPrice(result?.meltValue)} />
            </div>
        </div>
    )
}
