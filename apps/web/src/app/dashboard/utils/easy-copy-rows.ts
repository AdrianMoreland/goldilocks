import type { DisplayProduct } from "../components/table/product-grouping"

/** The parts of a Trade tool line that say which product it quotes and which table row it came from. */
interface CopyLine {
    productId: number | null
    /** Set once the line's product or variant was changed by hand; until then the line is its own row. */
    baseId?: number | null
}

/**
 * The rows Easy Copy should copy: the ticked ones, each swapped for the variant picked for it in the Trade tool.
 * `products` supplies the prices, so pass the table's own products or the ones repriced at a typed spot.
 */
export function easyCopyRows(ticked: DisplayProduct[], lines: CopyLine[], products: DisplayProduct[]): DisplayProduct[] {
    const byId = new Map(products.map((product) => [product.id, product]))
    return ticked.map((row) => {
        // The first match wins: ticked rows come before lines added by hand, which may repeat the same product.
        const line = lines.find((l) => (l.baseId ?? l.productId) === row.id)
        return byId.get(line?.productId ?? row.id) ?? byId.get(row.id) ?? row
    })
}
