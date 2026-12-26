import { formatMetalName } from "@/app/dashboard/utils/formatters"
import type { MetalType, TradeCartResponse } from "@goldilocks/shared-types"

/**
 * The Trade tool's one list, which can mix metals: each line keeps its own metal, and each metal is priced from its own
 * Trade tool spot.
 */

export const TRADE_METALS: readonly MetalType[] = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]

export interface TradeLine {
    id: number
    metal: MetalType
    /** Null while the line is still waiting for a product to be picked: it is left out of every total and copy. */
    productId: number | null
    /** The ticked table row this line came from, once its product or variant has been changed. */
    baseId?: number | null
    quantity: number
    percent: number
}

export const emptyLine = (metal: MetalType, id: number): TradeLine => ({ id, metal, productId: null, quantity: 1, percent: 0 })

/** Switching to a metal leaves exactly one unfilled line, for that metal, under whatever is already listed. */
export function withEmptyLine(lines: TradeLine[], metal: MetalType, newId: () => number): TradeLine[] {
    const kept = lines.filter((line) => line.productId !== null)
    const waiting = lines.find((line) => line.productId === null && line.metal === metal)
    return [...kept, waiting ?? emptyLine(metal, newId())]
}

/** The id of the line addToList would change: the product's own, else its metal's unfilled one, else the new one. */
export function lineToAddTo(lines: TradeLine[], added: TradeLine): number {
    const same = lines.find((line) => line.productId === added.productId)
    const waiting = lines.find((line) => line.productId === null && line.metal === added.metal)
    return (same ?? waiting ?? added).id
}

/** One more of a product (v09): its line goes up by one, else it fills that metal's unfilled line, else it goes at the end. */
export function addToList(lines: TradeLine[], added: TradeLine): TradeLine[] {
    const id = lineToAddTo(lines, added)
    const target = lines.find((line) => line.id === id)
    if (!target) return [...lines, added]
    return lines.map((line) => {
        if (line !== target) return line
        return line.productId === null ? { ...added, id } : { ...line, quantity: line.quantity + 1 }
    })
}

/**
 * The undo of addToList: one fewer on the line that press changed, whatever product it holds by now, and the line goes
 * with the last one.
 */
export function takeOneFromList(lines: TradeLine[], lineId: number): TradeLine[] {
    const target = lines.find((line) => line.id === lineId)
    if (!target) return lines
    if (target.quantity <= 1) return lines.filter((line) => line !== target)
    return lines.map((line) => (line === target ? { ...line, quantity: line.quantity - 1 } : line))
}

/**
 * Copies one metal's ticked table rows into the list: lines of that metal that are not ticked go, the ones that are keep
 * their place and figures, newly ticked rows are added at the end. Other metals are left alone.
 *
 * With nothing ticked every line stays, but no longer belongs to a row: ticking a row again then adds its own product,
 * not the one a line was switched to.
 */
export function syncTicked(lines: TradeLine[], metal: MetalType, ticked: number[], make: (productId: number) => TradeLine): TradeLine[] {
    if (!ticked.length) {
        const tied = (line: TradeLine) => line.metal === metal && line.baseId != null
        return lines.some(tied) ? lines.map((line) => (tied(line) ? { ...line, baseId: null } : line)) : lines
    }
    const rowOf = (line: TradeLine) => line.baseId ?? line.productId
    const used = new Set<number>()
    const kept = lines.filter((line) => {
        if (line.metal !== metal) return true
        const row = rowOf(line)
        if (row === null || !ticked.includes(row) || used.has(row)) return false
        used.add(row)
        return true
    })
    return [...kept, ...ticked.filter((id) => !used.has(id)).map(make)]
}

/** The table row a line stays tied to when its product changes: only a row that is actually ticked. */
export function originRow(line: TradeLine, ticked: number[]): number | null {
    if (line.baseId != null) return line.baseId
    return line.productId !== null && ticked.includes(line.productId) ? line.productId : null
}

const METAL_IN_NAME = /gold|silver|platinum|palladium/i

const WEIGHT_IN_NAME = /\d[\d./]*\s*(?:kg|g|oz)\b/i

/** "1kg Coin" -> "1kg Silver Coin": the metal goes after the weight, or in front when the name has none. */
export function withMetalName(name: string, metal: MetalType): string {
    if (METAL_IN_NAME.test(name)) return name
    const word = formatMetalName(metal)
    return WEIGHT_IN_NAME.test(name) ? name.replace(WEIGHT_IN_NAME, (weight) => `${weight} ${word}`) : `${word} ${name}`
}

export type ListCart = TradeCartResponse & {
    /** The spot each metal in the list was priced from. */
    spots: { metalType: MetalType; spot: number }[]
}

/** The list's total, only when every metal with a filled line is in it: a total that leaves a metal out is never shown. */
export function listTotal(lines: TradeLine[], result: ListCart | undefined): number | undefined {
    const complete = lines.every((line) => line.productId === null || result?.spots.some((s) => s.metalType === line.metal))
    return complete ? result?.totalPrice : undefined
}

/**
 * One result for the whole list from the per-metal carts, lines back in list order. A metal whose cart is missing is
 * left out, so the total is read through listTotal and callers that copy must first check every metal is priced.
 */
export function mergeCarts(lines: TradeLine[], carts: Partial<Record<MetalType, TradeCartResponse>>): ListCart | undefined {
    const metals = TRADE_METALS.filter((metal) => carts[metal] && lines.some((l) => l.metal === metal && l.productId !== null))
    const first = metals.length ? carts[metals[0]!] : undefined
    if (!first) return undefined

    const spots = metals.map((metalType) => ({ metalType, spot: carts[metalType]!.spot }))
    if (metals.length === 1) return { ...first, spots }

    const next: Partial<Record<MetalType, number>> = {}
    const merged = lines.flatMap((line) => {
        if (line.productId === null || !metals.includes(line.metal)) return []
        const at = next[line.metal] ?? 0
        next[line.metal] = at + 1
        const priced = carts[line.metal]!.lines[at]
        return priced ? [{ ...priced, product: withMetalName(priced.product, line.metal) }] : []
    })
    const totalWeight = metals.reduce((sum, metal) => sum + carts[metal]!.totalWeight, 0)
    const totalPrice = Math.round(metals.reduce((sum, metal) => sum + carts[metal]!.totalPrice, 0) * 100) / 100
    return { ...first, spots, lines: merged, totalWeight, totalPrice, averagePerGram: totalWeight ? totalPrice / totalWeight : 0 }
}
