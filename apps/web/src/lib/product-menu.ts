import { parseCoinName } from "@goldilocks/shared-types"

export type ProductMenuEntry<T> = { kind: "product"; product: T } | { kind: "family"; family: string; products: T[] }

/**
 * A metal's products as the Trade tool's menu lists them: bars one by one, then a submenu per coin family holding its
 * weights. Coins whose name gives no family ("1/10oz Coin") share the last submenu.
 */
export function productMenu<T extends { name: string }>(products: T[]): ProductMenuEntry<T>[] {
    const bars: T[] = []
    const families = new Map<string, T[]>()
    for (const product of products) {
        if (/bar\b/i.test(product.name)) {
            bars.push(product)
            continue
        }
        const read = parseCoinName(product.name).family
        const family = read === "Other" ? "Other coins" : read
        families.set(family, [...(families.get(family) ?? []), product])
    }
    const last = (family: string) => (family === "Other coins" ? 1 : 0)
    return [
        ...bars.map((product) => ({ kind: "product" as const, product })),
        ...[...families]
            .sort(([a], [b]) => last(a) - last(b) || a.localeCompare(b))
            .map(([family, list]) => ({ kind: "family" as const, family, products: list })),
    ]
}
