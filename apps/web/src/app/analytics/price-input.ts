/** A typed euro price: "3500", "3,500" or "3,500.50". A comma only ever groups thousands. */
const PRICE = /^([1-9]\d{0,2}(,\d{3})+|\d+)(\.\d{1,2})?$/

/** The number that will be saved, or null when the text is not a price or could be read two ways ("3,50", "3.500"). */
export function parsePrice(text: string): number | null {
    const typed = text.trim()
    if (!PRICE.test(typed)) return null
    const value = Number(typed.replaceAll(",", ""))
    return value > 0 && value <= 1_000_000 ? value : null
}
