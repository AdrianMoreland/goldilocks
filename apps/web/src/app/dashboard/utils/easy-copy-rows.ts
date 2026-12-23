import { computeTransactionPrice, GRAMS_PER_TROY_OUNCE, withCardFee, type TradeTransactionType } from "@goldilocks/shared-types"
import type { DisplayProduct } from "../components/table/product-grouping"

/** The parts of a Trade tool line that say which product it quotes, at what figure, and which table row it came from. */
interface CopyLine {
    productId: number | null
    /** Set once the line's product or variant was changed by hand; until then the line is its own row. */
    baseId?: number | null
    /** The line's premium (Price) or discount (Buyback), in percent. */
    percent?: number
}

/** What the Trade tool is quoting from: its side, its spot and its products' unrounded weights. */
export interface LineQuote {
    side: TradeTransactionType
    spot: number | null
    products: { id: number; weight: number }[]
    /** The card/cash fee is on. The rows passed in already carry it; a price worked out here needs it added. */
    cardFee?: boolean
}

/**
 * Prices a row at the line's own figure, the same way the Trade tool does. Only the side being quoted changes, and a
 * line still on the product's own figure keeps the table's prices.
 */
function atLinePercent(row: DisplayProduct, percent: number | undefined, quote: LineQuote | undefined): DisplayProduct {
    if (percent === undefined || !Number.isFinite(percent) || !quote?.spot) return row
    const buying = quote.side === "buying"
    const own = (buying ? row.spreadSell : Math.abs(row.spreadBuy)) * 100
    const weight = quote.products.find((product) => product.id === row.id)?.weight
    if (weight === undefined || Math.abs(percent - own) < 1e-4) return row

    const base = (quote.spot / GRAMS_PER_TROY_OUNCE) * weight
    if (!buying) return { ...row, spreadBuy: -percent / 100, priceBuy: computeTransactionPrice(base, "selling", percent) }
    const fee = (price: number) => (quote.cardFee ? withCardFee(price) : price)
    return {
        ...row,
        spreadSell: percent / 100,
        priceSell: fee(computeTransactionPrice(base * (1 + (row.vatRate ?? 0)), "buying", percent)),
        priceSellVatExcl: fee(computeTransactionPrice(base, "buying", percent)),
    }
}

/**
 * The rows Easy Copy should copy: the ticked ones, each swapped for the variant picked for it in the Trade tool and
 * priced at that line's figure. With nothing ticked, it is whatever the Trade tool is quoting.
 * `products` supplies the prices, so pass the table's own products or the ones repriced at a typed spot.
 */
export function easyCopyRows(
    ticked: DisplayProduct[],
    lines: CopyLine[],
    products: DisplayProduct[],
    quote?: LineQuote,
): DisplayProduct[] {
    const byId = new Map(products.map((product) => [product.id, product]))

    if (!ticked.length) {
        const rows = lines.flatMap((line) => {
            const product = line.productId === null ? undefined : byId.get(line.productId)
            return product ? [atLinePercent(product, line.percent, quote)] : []
        })
        // The copy has no quantity column, so two lines at the same figure would only repeat a row.
        return [...new Map(rows.map((row) => [`${row.id}|${row.spreadSell}|${row.spreadBuy}`, row])).values()]
    }

    return ticked.map((row) => {
        // The first match wins: ticked rows come before lines added by hand, which may repeat the same product.
        const line = lines.find((l) => (l.baseId ?? l.productId) === row.id)
        return atLinePercent(byId.get(line?.productId ?? row.id) ?? byId.get(row.id) ?? row, line?.percent, quote)
    })
}

/** The table row to untick when a line is removed: the one it came from, unless another line still uses it. */
export function rowToUntick(lines: (CopyLine & { id: number })[], removedId: number): number | null {
    const rowOf = (line: CopyLine) => line.baseId ?? line.productId
    const removed = lines.find((line) => line.id === removedId)
    const row = removed ? rowOf(removed) : null
    return lines.some((line) => line.id !== removedId && rowOf(line) === row) ? null : row
}
