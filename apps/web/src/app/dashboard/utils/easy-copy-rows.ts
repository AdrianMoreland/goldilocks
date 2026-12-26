import { computeTransactionPrice, GRAMS_PER_TROY_OUNCE, withCardFee, type MetalType, type TradeTransactionType } from "@goldilocks/shared-types"
import { withMetalName } from "@/lib/trade-list"
import type { DisplayProduct } from "../components/table/product-grouping"

/** The parts of a Trade tool line that say which product it quotes, at what figure, and which table row it came from. */
interface CopyLine {
    productId: number | null
    /** The ticked row the line came from, once its product or variant was changed; until then the line is its own row. */
    baseId?: number | null
    /** The line's premium (Price) or discount (Buyback), in percent. */
    percent?: number
}

/** What the Trade tool is quoting from: its side, its spot per metal and its products' unrounded weights. */
export interface LineQuote {
    side: TradeTransactionType
    spots: Partial<Record<MetalType, number | null>>
    products: { id: number; weight: number }[]
    /** The card/cash fee is on. The rows passed in already carry it; a price worked out here needs it added. */
    cardFee?: boolean
}

/**
 * Prices a row at the line's own figure, the same way the Trade tool does. Only the side being quoted changes, and a
 * line still on the product's own figure keeps the table's prices.
 */
function atLinePercent(row: DisplayProduct, percent: number | undefined, quote: LineQuote | undefined): DisplayProduct {
    const spot = quote?.spots[row.metalType]
    if (percent === undefined || !Number.isFinite(percent) || !quote || !spot) return row
    const buying = quote.side === "buying"
    const own = (buying ? row.spreadSell : Math.abs(row.spreadBuy)) * 100
    const weight = quote.products.find((product) => product.id === row.id)?.weight
    if (weight === undefined || Math.abs(percent - own) < 1e-4) return row

    const base = (spot / GRAMS_PER_TROY_OUNCE) * weight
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
 * The rows Easy Copy should copy: every filled line of the Trade list, in its order, priced at that line's figure.
 * Ticked table rows are already lines of that list. `products` supplies the prices, so pass the table's own products or
 * the ones repriced at a typed spot. With several metals in the list, each name says which metal it is.
 */
export function easyCopyRows(lines: CopyLine[], products: DisplayProduct[], quote?: LineQuote): DisplayProduct[] {
    const byId = new Map(products.map((product) => [product.id, product]))
    const rows = lines.flatMap((line) => {
        const product = line.productId === null ? undefined : byId.get(line.productId)
        return product ? [atLinePercent(product, line.percent, quote)] : []
    })
    // The copy has no quantity column, so two lines at the same figure would only repeat a row.
    const unique = [...new Map(rows.map((row) => [`${row.id}|${row.spreadSell}|${row.spreadBuy}`, row])).values()]
    return nameMixedMetals(unique)
}

/** In a list of more than one metal each name says its metal: bar names alone do not ("1oz Bar"). */
export function nameMixedMetals(rows: DisplayProduct[]): DisplayProduct[] {
    const mixed = new Set(rows.map((row) => row.metalType)).size > 1
    return mixed ? rows.map((row) => ({ ...row, name: withMetalName(row.name, row.metalType) })) : rows
}

/** The table row to untick when a line is removed: the one it came from, unless another line still uses it. */
export function rowToUntick(lines: (CopyLine & { id: number })[], removedId: number): number | null {
    const rowOf = (line: CopyLine) => line.baseId ?? line.productId
    const removed = lines.find((line) => line.id === removedId)
    const row = removed ? rowOf(removed) : null
    return lines.some((line) => line.id !== removedId && rowOf(line) === row) ? null : row
}
