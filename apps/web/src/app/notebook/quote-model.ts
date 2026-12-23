import {
    SPOT_RED_AFTER_MS,
    type MetalType,
    type NotebookCorrections,
    type NotebookQuote,
    type NotebookQuoteCreate,
    type ParsedNote,
    type Product,
    type TradeCartResponse,
    type TradeProduct,
    type SpotFreshnessState,
    type TradeTransactionType,
} from "@goldilocks/shared-types"
import type { TradeList } from "@/lib/notebook-channel"
import { defaultPercentFor } from "@/lib/trade-percent"

/** The note's products as quote requests, and saved quotes as what the Trade tool and the sheet take. Pure. */

export const METAL_NAMES: Record<MetalType, string> = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" }

/** Where a typed or imported spot is kept with the note. */
export const spotKey = (metal: MetalType) => `spot:${metal}`

/** Kept with the note: its "+2%" card/cash switch, "on" or absent. Saved quote prices are stored without the fee. */
export const CARD_FEE_KEY = "card-fee"

/** Kept with the note: the typed spot the latest quote was priced at, so clearing it asks for a new price. */
const quotedSpotKey = (metal: MetalType) => `quoted-spot:${metal}`

export const quotedSpots = (carts: Carts): NotebookCorrections =>
    Object.fromEntries(carts.map((c) => [quotedSpotKey(c.metalType), c.customSpot ? String(c.customSpot) : null]))

export function typedSpot(corrections: NotebookCorrections, metal: MetalType): number | undefined {
    const spot = Number(corrections[spotKey(metal)])
    return spot > 0 ? spot : undefined
}

export const sideOf = (parsed: ParsedNote): TradeTransactionType => (parsed.type === "buyback" ? "selling" : "buying")

/** The pricing settings' `getAdjustmentDelta`: the active market modes, as a fraction for one side. */
export type AdjustmentDelta = (metal: MetalType, side: "buy" | "sell") => number

/** The product's premium (Price) or discount (Buyback) plus any market mode, exactly as the Trade tool starts it. */
export function usualPercent(product: Product, side: TradeTransactionType, adjustment: AdjustmentDelta): number {
    const delta = adjustment(product.metalType, side === "buying" ? "sell" : "buy") * 100
    const percents = { id: product.id, premiumPct: product.spreadSell * 100, discountPct: Math.abs(product.spreadBuy) * 100 }
    return defaultPercentFor([percents as TradeProduct], product.id, side, delta)
}

export type Carts = NotebookQuoteCreate["carts"]

/** One cart per metal. A string says why the note cannot be priced yet. A typed percent stays as typed. */
export function cartsFrom(
    parsed: ParsedNote,
    products: readonly Product[],
    corrections: NotebookCorrections,
    adjustment: AdjustmentDelta,
): Carts | string {
    const side = sideOf(parsed)
    const carts: Carts = []
    for (const item of parsed.products) {
        const product = products.find((p) => p.id === item.productId)
        if (!product) return `Choose the product for "${item.raw}" first.`
        const metalType = product.metalType
        let cart = carts.find((c) => c.metalType === metalType)
        if (!cart) {
            const customSpot = typedSpot(corrections, metalType)
            cart = { metalType, ...(customSpot ? { customSpot } : {}), items: [] }
            carts.push(cart)
        }
        cart.items.push({ productId: product.id, quantity: item.quantity, percent: item.percent ?? usualPercent(product, side, adjustment) })
    }
    return carts.length ? carts : "No products in the note."
}

export const quoteMetals = (quote: NotebookQuote): MetalType[] => [...new Set(quote.lines.map((l) => l.metalType))]

const lineKey = (l: { productId: number; quantity: number; percent: number }) => `${l.productId}x${l.quantity}@${l.percent.toFixed(2)}`

/** Whether a saved quote still says what the note says: same side, lines and typed spot, including one since cleared. */
export function quoteMatches(
    quote: NotebookQuote,
    carts: Carts,
    side: TradeTransactionType,
    corrections: NotebookCorrections = {},
): boolean {
    const wanted = carts.flatMap((c) => c.items.map(lineKey)).sort()
    const got = quote.lines.map(lineKey).sort()
    return (
        quote.side === side &&
        wanted.join() === got.join() &&
        carts.every((c) => {
            const spot = c.customSpot ?? Number(corrections[quotedSpotKey(c.metalType)])
            if (!spot) return true
            const priced = quote.lines.filter((l) => l.metalType === c.metalType).every((l) => Math.abs(l.spot - spot) < 0.005)
            // A typed spot must be the quote's; a cleared one must not.
            return c.customSpot === undefined ? !priced : priced
        })
    )
}

const feedBehind = (state: SpotFreshnessState) => state === "late" || state === "stale"

/** Whether pricing now would use a live spot that may be out of date. */
export const liveSpotBehind = (state: SpotFreshnessState, carts: Carts): boolean => feedBehind(state) && carts.some((c) => !c.customSpot)

/**
 * Why a saved quote should not leave the note without a second look: it is as old as a red spot, or the price feed is
 * behind and it was priced off the feed. Null when it is fine.
 */
export function copyWarning(
    quote: NotebookQuote,
    state: SpotFreshnessState,
    corrections: NotebookCorrections,
    now = new Date(),
): string | null {
    if (now.getTime() - new Date(quote.createdAt).getTime() >= SPOT_RED_AFTER_MS) return "This quote uses an old spot."
    return feedBehind(state) && quoteMetals(quote).some((m) => !typedSpot(corrections, m)) ? "The live spot may be out of date." : null
}

/** One metal of a saved quote, in the shape the trade sheet rows and customer messages are built from. */
export function cartOf(quote: NotebookQuote, metal: MetalType): TradeCartResponse {
    const lines = quote.lines.filter((l) => l.metalType === metal)
    const totalPrice = lines.reduce((sum, l) => sum + l.lineTotal, 0)
    const totalWeight = lines.reduce((sum, l) => sum + l.weight * l.quantity, 0)
    return {
        metalType: metal,
        transactionType: quote.side,
        spot: lines[0]?.spot ?? 0,
        lines: lines.map((l) => ({ ...l, sku: "" })),
        totalPrice,
        totalWeight,
        averagePerGram: totalWeight ? totalPrice / totalWeight : 0,
    }
}

export function tradeListOf(quote: NotebookQuote, metal: MetalType): TradeList {
    const cart = cartOf(quote, metal)
    return {
        metal,
        side: quote.side,
        spot: cart.spot,
        items: cart.lines.map((l) => ({ productId: l.productId, productName: l.product, quantity: l.quantity, percent: l.percent })),
    }
}

/** In the order Business Central asks for it: name, phone, email, then products. */
export const contactDetails = (parsed: ParsedNote): string =>
    [parsed.name, parsed.phone, parsed.email, ...parsed.products.map((p) => `${p.quantity} x ${p.label}`)].filter(Boolean).join("\n")
