import * as React from "react"
import type { MetalType } from "@/lib/types"
import type { TradeTransactionType } from "@goldilocks/shared-types"

/** What the search box (`preview.v20`) asks Pricing to show once it is on screen. Kept in memory only. */
export type PricingRequest = { kind: "product"; sku: string; metalType: MetalType } | { kind: "quote"; /** The side to open it on; left out keeps the one in use. */ side?: TradeTransactionType } | { kind: "market-mode"; /** The cog is gone: open the button at the top of Pricing instead. */ button?: boolean }

let pending: PricingRequest | null = null
let cardFee = false

/** Whether the Pricing table is showing card prices. False away from Pricing: it opens with the fee off. */
export function publishCardFee(on: boolean) {
    cardFee = on
}
export const tableCardFee = () => cardFee
const listeners = new Set<() => void>()

export function askPricing(request: PricingRequest) {
    pending = request
    listeners.forEach((listener) => listener())
}

/** Hands the request to Pricing once: on arrival, or at once when Pricing is already open. */
export function usePricingRequest(handle: (request: PricingRequest) => void) {
    const latest = React.useRef(handle)
    React.useEffect(() => {
        latest.current = handle
    })
    React.useEffect(() => {
        const take = () => {
            const request = pending
            pending = null
            if (request) latest.current(request)
        }
        take()
        listeners.add(take)
        return () => {
            listeners.delete(take)
        }
    }, [])
}
