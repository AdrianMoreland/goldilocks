import type { MatchCatalogue, NotebookLastOrder, NotebookNoteType } from "@goldilocks/shared-types"
import type { TradeList } from "@/lib/notebook-channel"
import type { NoteDraft } from "./note-body"
import { correctItem, readNote } from "./note-model"
import { CARD_FEE_KEY, spotKey } from "./quote-model"
import { addNoteScrap } from "./note-scrap"
import { preview } from "@/config/features"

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
    // Scrap (v05) has no product to read out of the text, so its lines are kept with the note's corrections.
    if (preview.v05 && list.side === "selling" && list.scrap?.length) {
        corrections = addNoteScrap(corrections, list.scrap)
        if (readNote(text, corrections, catalogue, writtenAt).type === null) corrections = { ...corrections, type: "buyback" }
    }
    return { text, corrections }
}

/** What to say when a Trade tool list lands on a note of the other side; null when they agree. */
export function sideWarning(noteType: NotebookNoteType | null, side: TradeList["side"]): string | null {
    const listType = side === "buying" ? "quote" : "buyback"
    if ((noteType !== "quote" && noteType !== "buyback") || noteType === listType) return null
    return `Added. The Trade tool was on ${side === "buying" ? "Price" : "Buyback"}, but this note is a ${noteType}: check the type.`
}

/**
 * The customer's previous order, one line per product at the usual percentage: what was paid then is not repeated.
 */
export function appendLastOrder(draft: NoteDraft, order: NotebookLastOrder, catalogue: MatchCatalogue, writtenAt: Date): Partial<NoteDraft> {
    const before = draft.text.trimEnd()
    const lines = order.lines.map((l) => `${l.quantity}x ${l.product}`)
    const text = before ? `${before}\n${lines.join("\n")}` : lines.join("\n")
    const firstLine = before ? before.split("\n").length : 0

    let corrections = draft.corrections
    if (readNote(text, corrections, catalogue, writtenAt).type === null) corrections = { ...corrections, type: "quote" }
    for (const product of readNote(text, corrections, catalogue, writtenAt).products) {
        const item = order.lines[product.lineIndex - firstLine]
        if (!item?.productId || !item.metalType) continue
        corrections = correctItem(corrections, product.key, {
            productId: item.productId,
            label: item.product,
            quantity: item.quantity,
            metal: item.metalType,
        })
    }
    return { text, corrections }
}
