import type { MatchCatalogue } from "@goldilocks/shared-types"
import type { TradeList } from "@/lib/notebook-channel"
import type { NoteDraft } from "./note-body"
import { correctItem, readNote } from "./note-model"
import { CARD_FEE_KEY, spotKey } from "./quote-model"

/**
 * A list sent from the Trade tool: one line of text per product, with the product, quantity, percent and metal pinned
 * so the reading cannot drift. The spot quoted from is kept with the note until priced.
 */
export function appendTradeList(draft: NoteDraft, list: TradeList, catalogue: MatchCatalogue, writtenAt: Date): Partial<NoteDraft> {
    const before = draft.text.trimEnd()
    const lines = list.items.map((i) => `${i.quantity}x ${i.productName} ${i.percent}%`)
    const text = before ? `${before}\n${lines.join("\n")}` : lines.join("\n")
    const firstLine = before ? before.split("\n").length : 0

    let corrections: NoteDraft["corrections"] = { ...draft.corrections, [spotKey(list.metal)]: String(list.spot) }
    const read = readNote(text, corrections, catalogue, writtenAt)
    if (read.type === null) corrections = { ...corrections, type: list.side === "buying" ? "quote" : "buyback" }
    // A list without the fee leaves the note's own switch as it was.
    if (list.cardFee) corrections = { ...corrections, [CARD_FEE_KEY]: "on" }

    for (const product of readNote(text, corrections, catalogue, writtenAt).products) {
        const item = list.items[product.lineIndex - firstLine]
        if (!item) continue
        corrections = correctItem(corrections, product.key, {
            productId: item.productId,
            label: item.productName,
            quantity: item.quantity,
            percent: item.percent,
            metal: list.metal,
        })
    }
    return { text, corrections }
}
