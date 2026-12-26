import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
    DEFAULT_ADJUSTMENTS,
    type AdjustmentGroup,
    type GroupAdjustment,
    type MarketAdjustments,
    type MarketModeState,
    type UpdateMarketAdjustmentsRequest,
} from "@goldilocks/shared-types"
import { useMarketModeApi } from "@/api/market-mode.api"
import { useAuth } from "@/contexts/auth-context"
import { queryKeys } from "@/lib/query-keys"
import type { MetalType } from "@/lib/types"

/**
 * Market-condition modes (held on the server and shared by every user, set by
 * an admin or manager) + per-metal-group adjustment percentages (also shared,
 * set by an admin only) — ported
 * from the pricing workbook's SETTINGS sheet ("Merrion Gold — Pricing
 * Control Centre"). Modes stack additively, matching the sheet's own note:
 * "Weekend + Shortage ON = both adjustments active simultaneously."
 *
 * Weekend/Volatile widen the spread both ways (worse for the customer on
 * both buy and sell) — "wider spread for closed markets" / "tight
 * adjustment for fast-moving prices". Metal Shortage instead makes both
 * sides better for the customer selling to us: it reduces the buy-side
 * discount and increases the sell-side premium ("sell more / buy closer to
 * spot") — the sheet's own labels for its two shortage columns.
 */

export type MetalGroup = AdjustmentGroup
export type { GroupAdjustment }

export type MarketMode = "weekend" | "volatile" | "shortage"

const MODE_LABELS: Record<MarketMode, string> = {
    weekend: "WEEKEND",
    volatile: "VOLATILE",
    shortage: "METAL SHORTAGE",
}

export function metalGroupFor(metal: MetalType): MetalGroup {
    if (metal === "GOLD") return "GOLD"
    if (metal === "SILVER") return "SILVER"
    return "PGM" // PLATINUM + PALLADIUM
}

interface PricingSettingsContextValue {
    modes: Record<MarketMode, boolean>
    /** Only admins and managers may change the shared mode; the server enforces it too. */
    canChangeModes: boolean
    /** Who last changed the shared mode and when, for the banner and Settings tab. Null until it has ever been set. */
    modeChangedBy: string | null
    modeChangedAt: string | null
    toggleMode: (mode: MarketMode) => void
    /** False until the server has said which modes are on: `modes` reads all off until then. */
    modesKnown: boolean
    /** True when that could not be fetched at all. */
    modesUnavailable: boolean
    /** A change is on its way to the server. */
    savingModes: boolean
    /** The shared percentages every quote is priced with: the server's, or the defaults if it cannot answer. */
    adjustments: Record<MetalGroup, GroupAdjustment>
    /** False only while the shared percentages are being fetched for the first time: don't price yet. */
    adjustmentsReady: boolean
    /** True when they could never be fetched, so the defaults are in use. */
    adjustmentsUnavailable: boolean
    adjustmentsChangedBy: string | null
    adjustmentsChangedAt: string | null
    /** Admins only; the server enforces it too. */
    saveAdjustments: (changes: UpdateMarketAdjustmentsRequest, onSaved?: () => void) => void
    savingAdjustments: boolean
    activeStatusLabel: string
    /** Additive delta to apply to a product's premium % (sell) or discount magnitude % (buy), given the active modes. */
    getAdjustmentDelta: (metal: MetalType, side: "buy" | "sell") => number
}

const PricingSettingsContext = React.createContext<PricingSettingsContextValue | null>(null)

export function PricingSettingsProvider({ children }: { children: React.ReactNode }) {
    const api = useMarketModeApi()
    const queryClient = useQueryClient()
    const { isAdmin, user } = useAuth()
    const canChangeModes = isAdmin || user?.role === "MANAGER"

    // Polled so a manager's change reaches every open dashboard within a minute without a reload.
    const modeQuery = useQuery({
        queryKey: queryKeys.marketMode,
        queryFn: api.getMarketMode,
        refetchInterval: 30_000,
    })
    const state = modeQuery.data
    const modesKnown = state !== undefined
    const modesUnavailable = !modesKnown && modeQuery.isError
    const modes = React.useMemo<Record<MarketMode, boolean>>(
        () => ({ weekend: state?.weekend ?? false, volatile: state?.volatile ?? false, shortage: state?.shortage ?? false }),
        [state?.weekend, state?.volatile, state?.shortage],
    )

    const setModesMutation = useMutation({
        mutationFn: api.setMarketMode,
        onSuccess: (saved: MarketModeState) => queryClient.setQueryData(queryKeys.marketMode, saved),
        onError: () => toast.error("Couldn't change the market mode. It stays as it was."),
    })

    const savingModes = setModesMutation.isPending

    // Polled like the mode, so an admin's change reaches every open dashboard within a minute.
    const adjustmentsQuery = useQuery({
        queryKey: queryKeys.marketAdjustments,
        queryFn: api.getAdjustments,
        refetchInterval: 30_000,
    })
    const shared = adjustmentsQuery.data
    const adjustments = shared?.groups ?? DEFAULT_ADJUSTMENTS
    // `isFetched` stays true while a failed query retries; `isPending` and `isError` flip back on every poll, which
    // would stop the Notebook pricing each time.
    const adjustmentsReady = adjustmentsQuery.isFetched
    const adjustmentsUnavailable = !shared && adjustmentsQuery.isFetched

    const { mutate: mutateAdjustments, isPending: savingAdjustments } = useMutation({
        mutationFn: api.setAdjustments,
        onSuccess: (saved: MarketAdjustments) => {
            queryClient.setQueryData(queryKeys.marketAdjustments, saved)
            toast.success("Percentages saved for everyone.")
        },
        onError: () => toast.error("Couldn't save the percentages. They stay as they were."),
    })
    const saveAdjustments = React.useCallback(
        (changes: UpdateMarketAdjustmentsRequest, onSaved?: () => void) => mutateAdjustments(changes, { onSuccess: onSaved }),
        [mutateAdjustments],
    )

    const toggleMode = React.useCallback(
        (mode: MarketMode) => {
            if (!canChangeModes) return
            setModesMutation.mutate({ ...modes, [mode]: !modes[mode] })
        },
        [canChangeModes, modes, setModesMutation],
    )

    const activeStatusLabel = React.useMemo(() => {
        const active = (Object.keys(modes) as MarketMode[]).filter((m) => modes[m])
        if (!active.length) return "STANDARD"
        return active.map((m) => MODE_LABELS[m]).join(" + ")
    }, [modes])

    const getAdjustmentDelta = React.useCallback(
        (metal: MetalType, side: "buy" | "sell") => {
            const adj = adjustments[metalGroupFor(metal)]
            let delta = 0
            if (modes.weekend) delta += side === "buy" ? adj.wkdBuy : adj.wkdSell
            if (modes.volatile) delta += side === "buy" ? adj.volBuy : adj.volSell
            if (modes.shortage) delta += side === "buy" ? -adj.shortageBuyReduction : adj.shortageSellIncrease
            return delta
        },
        [modes, adjustments],
    )

    const value = React.useMemo<PricingSettingsContextValue>(
        () => ({ modes, canChangeModes, modeChangedBy: state?.updatedBy ?? null, modeChangedAt: state?.updatedAt ?? null, toggleMode, modesKnown, modesUnavailable, savingModes, adjustments, adjustmentsReady, adjustmentsUnavailable, adjustmentsChangedBy: shared?.updatedBy ?? null, adjustmentsChangedAt: shared?.updatedAt ?? null, saveAdjustments, savingAdjustments, activeStatusLabel, getAdjustmentDelta }),
        [modes, canChangeModes, state?.updatedBy, state?.updatedAt, toggleMode, modesKnown, modesUnavailable, savingModes, adjustments, adjustmentsReady, adjustmentsUnavailable, shared?.updatedBy, shared?.updatedAt, saveAdjustments, savingAdjustments, activeStatusLabel, getAdjustmentDelta],
    )

    return <PricingSettingsContext.Provider value={value}>{children}</PricingSettingsContext.Provider>
}

export function usePricingSettings() {
    const ctx = React.useContext(PricingSettingsContext)
    if (!ctx) {
        throw new Error("usePricingSettings must be used within a PricingSettingsProvider")
    }
    return ctx
}
