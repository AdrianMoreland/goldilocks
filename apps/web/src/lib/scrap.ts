import { MELT_CATEGORIES, MeltCategoryKeyEnum, type MeltCategoryKey, type MetalType } from "@goldilocks/shared-types"
import { z } from "zod"
import { listTotal, type ListCart, type TradeLine } from "./trade-list"

/**
 * Scrap gold or silver as a line of a Buyback quote (card V-05). The API's melt call prices each one; nothing here
 * works out a price. A scrap line has no product, so it is kept apart from the product lines.
 */

export const scrapItemSchema = z.object({ category: MeltCategoryKeyEnum, weight: z.number().positive() })
export type ScrapItem = z.infer<typeof scrapItemSchema>

/** A line in the Trade tool. A weight of 0 is a line still waiting for one: it is left out of every total and copy. */
export interface ScrapLine extends ScrapItem {
    id: number
}

export interface PricedScrap extends ScrapLine {
    metal: MetalType
    spot: number
    /** What the melt call answered for this line. */
    value: number
}

export type QuoteCart = ListCart & { scrap?: PricedScrap[] }

export const scrapMetal = (category: MeltCategoryKey): MetalType => MELT_CATEGORIES[category].metal

export const isWeighed = (line: ScrapLine) => Number.isFinite(line.weight) && line.weight > 0

/** How a scrap line is written everywhere: "Scrap 22ct 10g". */
export const scrapName = ({ category, weight }: ScrapItem) => `Scrap ${category} ${Math.round(weight * 10000) / 10000}g`

const cents = (value: number) => Math.round(value * 100) / 100

/** The products' total plus each scrap line's melt value. */
export const sumWithScrap = (productTotal: number, scrap: { value: number }[]) =>
    cents(scrap.reduce((sum, line) => sum + line.value, productTotal))

/**
 * The quote's total, or undefined while any filled line, product or scrap, has no price: a total that leaves a line
 * out is never shown.
 */
export function quoteTotal(lines: TradeLine[], cart: ListCart | undefined, filled: ScrapLine[], priced: PricedScrap[]): number | undefined {
    if (!filled.length) return listTotal(lines, cart)
    if (priced.length !== filled.length) return undefined
    const products = lines.some((line) => line.productId !== null) ? listTotal(lines, cart) : 0
    return products === undefined ? undefined : sumWithScrap(products, priced)
}
