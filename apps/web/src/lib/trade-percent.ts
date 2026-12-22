import type { TradeProduct, TradeTransactionType } from "@goldilocks/shared-types"

/** The side and market-mode adjustment (percentage points) a list's percentages were filled in under. */
export interface PriceBasis {
    side: TradeTransactionType
    delta: number
}

// 'buying' = customer buys from us (our sell side, premium); 'selling' = customer sells to us (discount) - see
// pricing-settings-context's getAdjustmentDelta, which speaks in those terms.
export function defaultPercentFor(
    products: TradeProduct[],
    productId: number | null,
    side: TradeTransactionType,
    delta = 0,
): number {
    const product = products.find((p) => p.id === productId)
    if (!product) return 0
    const base = side === "buying" ? product.premiumPct : product.discountPct
    // Rounded: premium (5.9) plus a mode delta (0.5) carries float noise otherwise.
    return Math.round(Math.max(0, base + delta) * 1e4) / 1e4
}

/**
 * Flipping Price/Buyback re-defaults every line. A market-mode change alone only moves the lines still on the old
 * default, so a percentage typed by hand stays.
 */
export function repriceItems<T extends { productId: number | null; percent: number }>(
    items: T[],
    products: TradeProduct[],
    from: PriceBasis,
    to: PriceBasis,
): T[] {
    const flipped = from.side !== to.side
    if (!flipped && from.delta === to.delta) return items
    return items.map((item) =>
        flipped || item.percent === defaultPercentFor(products, item.productId, from.side, from.delta)
            ? { ...item, percent: defaultPercentFor(products, item.productId, to.side, to.delta) }
            : item,
    )
}
