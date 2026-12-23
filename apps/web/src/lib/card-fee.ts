import { withCardFee, type NotebookQuote, type TradeCartResponse } from "@goldilocks/shared-types"

/**
 * The card/cash fee on what the dashboard already priced. Only selling prices take it: buyback, premium and discount
 * stay as they were. Each unit is rounded up first and then multiplied, so the table, the tools and every copy agree.
 */

export const feeProducts = <T extends { priceSell: number; priceSellVatExcl: number }>(products: T[]): T[] =>
    products.map((product) => ({
        ...product,
        priceSell: withCardFee(product.priceSell),
        priceSellVatExcl: withCardFee(product.priceSellVatExcl),
    }))

const feeLine = <T extends { unitPrice: number; quantity: number }>(line: T) => {
    const unitPrice = withCardFee(line.unitPrice)
    return { ...line, unitPrice, lineTotal: unitPrice * line.quantity }
}

const sum = (lines: { lineTotal: number }[]) => lines.reduce((total, line) => total + line.lineTotal, 0)

export function feeCart(cart: TradeCartResponse): TradeCartResponse {
    if (cart.transactionType !== "buying") return cart
    const lines = cart.lines.map(feeLine)
    const totalPrice = sum(lines)
    return { ...cart, lines, totalPrice, averagePerGram: cart.totalWeight ? totalPrice / cart.totalWeight : 0 }
}

export function feeQuote(quote: NotebookQuote): NotebookQuote {
    if (quote.side !== "buying") return quote
    const lines = quote.lines.map(feeLine)
    return { ...quote, lines, total: sum(lines) }
}
