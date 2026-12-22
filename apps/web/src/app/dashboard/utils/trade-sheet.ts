import type { TradeCartResponse } from "@goldilocks/shared-types"

/** Who and where the trade sheet rows are filed under when a person has not set their own. */
export const TRADE_SHEET_DEFAULTS = { initials: "AM", branch: "DU" } as const

/** Optional details for the rows. Anything left out or empty keeps the default (customer: blank). */
export interface TradeSheetParty {
    customer?: string
    initials?: string
    branch?: string
}

/**
 * Typed text made safe to paste as one spreadsheet cell: tabs, line breaks and other control characters become
 * spaces, and leading characters that would start a formula or a quoted field are dropped.
 */
function textCell(value: string | undefined): string {
    return (value ?? "")
        .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ")
        .replace(/^[\s=+\-@'"\uFF1D\uFF0B\uFF0D\uFF20]+/, "")
        .trim()
}

/** Columns A to C: branch, initials, customer. */
function partyCells(party: TradeSheetParty): string[] {
    return [
        textCell(party.branch) || TRADE_SHEET_DEFAULTS.branch,
        textCell(party.initials) || TRADE_SHEET_DEFAULTS.initials,
        textCell(party.customer),
    ]
}

const QUOTE_ONLY = "Quote Only"
/** Columns I to M stay empty on a quote row. */
const EMPTY_I_TO_M = ["", "", "", "", ""]

/**
 * Goldilocks gold product names as the IE Gold sheet's Product drop-down spells them. A product not listed here
 * (a generic coin, Double Sovereign, the 20g CombiBar and PAMP bar) is pasted under its own name, which the sheet
 * then flags as not in the drop-down, so it is picked by hand.
 */
const GOLD_SHEET_NAMES: Readonly<Record<string, string>> = {
    "1 oz Gold PAMP Bar": "1oz PAMP",
    "1/10oz US Eagle": "1/10oz eagle",
    "1/2oz US Eagle": "1/2oz eagle",
    "1/4oz US Eagle": "1/4oz Eagle",
    "1oz US Eagle": "1oz Eagle",
    "10 g Gold PAMP Bar": "10g PAMP",
    "50 g Gold PAMP Bar": "50g PAMP",
    "100 g Gold PAMP Bar": "100g PAMP",
    "5 g Gold PAMP Diwali Bar": "5g Diwali bar",
    "50 g Gold CombiBar": "50g Combi bar",
    "100 g Gold CombiBar": "100g CombiBar",
    "1g Gold Bar": "1g Bar",
    "2g Gold Bar": "2g Bar",
    "2.5g Gold Bar": "2.5 g bar",
    "5g Gold Bar": "5g bar",
    "10g Gold Bar": "10g bar",
    "20g Gold Bar": "20g bar",
    "50g Gold Bar": "50g bar",
    "100g Gold Bar": "100g bar",
    "250g Gold Bar": "250g bar",
    "500g Gold Bar": "500g bar",
    "1kg Gold Bar": "1KG bar",
    "1oz Gold Bar": "1oz bar",
    "1oz Britannia": "1oz Britannia",
    "1oz Kangaroo": "1oz Kangaroo",
    "1oz Krugerrand": "1oz Krugerrand",
    "1oz Maple Leaf": "1oz Maple",
    "1oz Philharmonic": "1oz Philharmonics",
    "1oz Tree of Life": "1oz Tree of Life",
    "Full Sovereign": "Full Sovereign",
    "Half Sovereign": "Half Sovereign",
}

/** The name a product goes into column E under: the sheet's drop-down spelling where one is known. */
export function tradeSheetProductName(product: string, metal: string): string {
    const name = product.replace(/[\t\r\n]+/g, " ").trim()
    return (metal === "GOLD" ? GOLD_SHEET_NAMES[name] : undefined) ?? name
}

/** Today as the trade sheet writes it: dd/mm/yyyy. */
export function tradeSheetDate(date: Date = new Date()): string {
    const dd = String(date.getDate()).padStart(2, "0")
    const mm = String(date.getMonth() + 1).padStart(2, "0")
    return `${dd}/${mm}/${date.getFullYear()}`
}

/** A spot as a plain number cell: no thousands separator or currency sign, at most two decimals. */
function spotCell(spot: number): string {
    return String(Math.round(spot * 100) / 100)
}

/**
 * One tab-separated row per cart line, columns A to N of the IE Gold / IE Silver trade sheet:
 * branch, initials, customer (blank unless given), qty, product, date, spot, "Quote Only", I–M blank, "Quote Only".
 * Pasted into column A of the next free row, it fills that many rows.
 */
export function buildTradeSheetRows(
    cart: Pick<TradeCartResponse, "lines" | "spot" | "metalType">,
    date: Date = new Date(),
    party: TradeSheetParty = {},
): string {
    const day = tradeSheetDate(date)
    const spot = spotCell(cart.spot)
    const who = partyCells(party)
    return cart.lines
        .map((line) =>
            [
                ...who,
                String(line.quantity),
                tradeSheetProductName(line.product, cart.metalType),
                day,
                spot,
                QUOTE_ONLY,
                ...EMPTY_I_TO_M,
                QUOTE_ONLY,
            ].join("\t"),
        )
        .join("\n")
}

/** A money cell: a plain number, no separator or currency sign, at most two decimals. */
const moneyCell = spotCell

/**
 * Price Paid is a formula on the sheet (price per item x qty). Pasted as text it would overwrite that formula with a
 * number, so the row carries the same formula instead. It reads its own row at paste time, so it lands right on any row.
 */
const PRICE_PAID_FORMULA = "=INDEX(D:D,ROW())*INDEX(I:I,ROW())"

/**
 * One tab-separated row per cart line, columns A to I of the IE Gold / IE Silver PURCHASES tab:
 * A branch, B initials, C client (blank unless given), D qty, E product, F spot price, G received (blank),
 * H price paid (the sheet's formula), I price per item.
 * The row stops at I so the formula columns after it (Gold Oz and the rest) are left as they are.
 * The tab already says the metal, so the product is not prefixed with it.
 */
export function buildTradeSheetPurchaseRows(
    cart: Pick<TradeCartResponse, "lines" | "spot" | "metalType">,
    party: TradeSheetParty = {},
): string {
    const spot = spotCell(cart.spot)
    const who = partyCells(party)
    return cart.lines
        .map((line) =>
            [
                ...who,
                String(line.quantity),
                tradeSheetProductName(line.product, cart.metalType),
                spot,
                "",
                PRICE_PAID_FORMULA,
                moneyCell(line.unitPrice),
            ].join("\t"),
        )
        .join("\n")
}
