import type { TradeCartResponse } from "@goldilocks/shared-types"

/** Who and where the trade sheet rows are filed under. Fixed for now; one person, one branch. */
export const TRADE_SHEET_DEFAULTS = { initials: "AM", branch: "DU" } as const

const QUOTE_ONLY = "Quote Only"
/** Columns I to M stay empty on a quote row. */
const EMPTY_I_TO_M = ["", "", "", "", ""]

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
 * branch, initials, customer (left blank), qty, product, date, spot, "Quote Only", I–M blank, "Quote Only".
 * Pasted into column A of the next free row, it fills that many rows.
 */
export function buildTradeSheetRows(cart: Pick<TradeCartResponse, "lines" | "spot">, date: Date = new Date()): string {
    const day = tradeSheetDate(date)
    const spot = spotCell(cart.spot)
    return cart.lines
        .map((line) =>
            [
                TRADE_SHEET_DEFAULTS.branch,
                TRADE_SHEET_DEFAULTS.initials,
                "",
                String(line.quantity),
                line.product.replace(/[\t\r\n]+/g, " "),
                day,
                spot,
                QUOTE_ONLY,
                ...EMPTY_I_TO_M,
                QUOTE_ONLY,
            ].join("\t"),
        )
        .join("\n")
}
