import { NOTEBOOK_FOLLOW_UP_DAYS, type NotebookNoteCreate, type TradeCartResponse, type TradeTransactionType } from "@goldilocks/shared-types"
import { formatPrice } from "./formatters"
import { scrapName, sumWithScrap, type PricedScrap } from "@/lib/scrap"
import type { MessageChannel } from "./customer-message"

/**
 * The to-do "Remind me to follow up" saves in the notebook: the quote's items and total, due in two days. It carries
 * no customer name or contact details. The text is what the notebook would read back as this same single to-do.
 */
export function followUpNote(
    cart: TradeCartResponse & { scrap?: PricedScrap[] },
    transactionType: TradeTransactionType,
    channel: MessageChannel,
    now = new Date(),
): NotebookNoteCreate {
    const side = transactionType === "buying" ? "Price" : "Buyback"
    const scrap = cart.scrap ?? []
    const items = [
        ...cart.lines.map((l) => `${l.quantity} x ${l.product} ${formatPrice(l.lineTotal)}`),
        ...scrap.map((l) => `${scrapName(l)} ${formatPrice(l.value)}`),
    ].join(", ")
    const total = scrap.length ? sumWithScrap(cart.totalPrice, scrap) : cart.totalPrice
    const by = channel === "whatsapp" ? "WhatsApp" : "email"
    const line = `Follow up on ${side} quote by ${by}, total ${formatPrice(total)} - ${items}`.slice(0, 500)
    const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + NOTEBOOK_FOLLOW_UP_DAYS, 10)
    return { type: "task", status: "open", text: `task\n${line}`, tasks: [{ text: line, dueAt: due.toISOString(), done: false }] }
}
