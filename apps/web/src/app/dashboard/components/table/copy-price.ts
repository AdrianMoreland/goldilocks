import { toast } from "sonner"
import { trackAction } from "@/lib/activity"
import { formatPrice } from "../../utils/formatters"
import type { DisplayProduct } from "./product-grouping"

export type PriceSide = "price" | "buyback"

/** Copies one product's figure on one side as a single line of text. */
export async function copyPrice(p: DisplayProduct, side: PriceSide) {
    const label = side === "price" ? "Price" : "Buyback"
    const text = `${p.name}: ${label} ${formatPrice(side === "price" ? p.priceSell : p.priceBuy)}`
    try {
        await navigator.clipboard.writeText(text)
        toast.success(`Copied ${text}`)
        trackAction("price.copy", `${p.name} · ${label}`)
    } catch {
        toast.error("Couldn't copy - your browser blocked clipboard access")
    }
}
