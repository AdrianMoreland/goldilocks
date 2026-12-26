import { useQuery } from "@tanstack/react-query"
import { spotFreshness, type MarketModeState, type SpotFreshnessState } from "@goldilocks/shared-types"
import { useMarketDataApi } from "@/api/market-data.api"
import { useMarketModeApi } from "@/api/market-mode.api"
import { formatAge } from "@/app/dashboard/utils/formatters"
import { queryKeys } from "@/lib/query-keys"

const PRICES: Record<SpotFreshnessState, string> = {
    fresh: "Prices are up to date",
    late: "Prices are late",
    stale: "Prices are out of date",
    closed: "Market closed, closing prices",
    unknown: "No prices yet",
}

function modeText(mode: MarketModeState) {
    const on = [mode.weekend && "Weekend", mode.volatile && "Volatile", mode.shortage && "Shortage"].filter(Boolean)
    return on.length ? on.join(", ") : "Normal"
}

/** How fresh prices are and the market mode, each asked separately so one failing still shows the other. */
export function StatusLine() {
    const marketData = useMarketDataApi()
    const marketMode = useMarketModeApi()
    const status = useQuery({ queryKey: queryKeys.spotStatus, queryFn: () => marketData.getSpotStatus(), refetchInterval: 60_000 })
    const mode = useQuery({ queryKey: queryKeys.marketMode, queryFn: marketMode.getMarketMode, refetchInterval: 60_000 })
    // Ages are worked out from now: reading dataUpdatedAt redraws them after each check.
    void status.dataUpdatedAt

    let prices = "Checking prices…"
    let warn = false
    if (status.isError) {
        prices = "Price status could not be loaded"
        warn = true
    } else if (status.data) {
        const { state, priceAgeMs } = spotFreshness({ snapshotAt: status.data.snapshotAt, lastFetchAt: status.data.lastFetchAt, now: new Date() })
        prices = priceAgeMs === null ? PRICES[state] : `${PRICES[state]} (${formatAge(priceAgeMs)})`
        warn = state === "late" || state === "stale" || state === "unknown"
    }

    return (
        <p role="status" className="bg-card flex flex-wrap gap-x-4 gap-y-1 rounded-xl border px-4 py-3 text-sm">
            <span className={warn ? "text-destructive font-medium" : undefined}>{prices}</span>
            <span className={mode.isError ? "text-destructive" : undefined}>
                {mode.data ? `Market mode: ${modeText(mode.data)}` : mode.isError ? "Market mode could not be loaded" : "Checking market mode…"}
            </span>
        </p>
    )
}
