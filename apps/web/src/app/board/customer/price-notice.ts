import type { SpotFreshnessState } from "@goldilocks/shared-types"
import type { FeedStatus } from "@/hooks/use-market-data.hook"

export const OUT_OF_DATE_NOTICE = "These prices may be out of date. Please ask a member of staff before buying."
export const MARKET_CLOSED_NOTICE = "The metals market is closed. These are closing prices."

/** What a customer is told about the age of the prices on screen; null while there is nothing to say. */
export function priceNotice({
    freshness,
    feedStatus,
    failed,
    metalDoubtful,
}: {
    freshness: SpotFreshnessState
    feedStatus: FeedStatus
    /** The last full price load failed. */
    failed: boolean
    /** The shown metal's price is a fallback or missing. */
    metalDoubtful: boolean
}): string | null {
    if (failed || metalDoubtful || feedStatus === "offline") return OUT_OF_DATE_NOTICE
    if (freshness === "late" || freshness === "stale" || freshness === "unknown") return OUT_OF_DATE_NOTICE
    return freshness === "closed" ? MARKET_CLOSED_NOTICE : null
}
