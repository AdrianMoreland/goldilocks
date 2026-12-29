import type { TradeCartResponse, TradeTransactionType } from "@goldilocks/shared-types"
import { formatPrice, formatSpot } from "./formatters"
import { escapeHtml, renderHtmlTable } from "./html-table"
import { scrapName, sumWithScrap, type PricedScrap } from "@/lib/scrap"

export type MessageChannel = "whatsapp" | "email"

interface MessageInput {
    channel: MessageChannel
    /** Which side the clerk is quoting - decides the closing paragraph. */
    transactionType: TradeTransactionType
    inStock: boolean
    /** The customer's name for the greeting; left out keeps the unnamed one. */
    customer?: string
    /** The quote on screen. A list with several metals carries the spot of each. */
    cart: TradeCartResponse & {
        spots?: { metalType: TradeCartResponse["metalType"]; spot: number }[]
        /** Scrap lines of a Buyback quote (v05). With any, the message also gives the total. */
        scrap?: PricedScrap[]
    }
    /** The same items priced from the other side; when present, both Price and Buyback are shown. */
    otherCart?: TradeCartResponse
    /**
     * The company wording and the clerk's sign-off from Settings, placeholders already filled. Absent (or null
     * parts) keeps the built-in text exactly as before.
     */
    wording?: { opening: string | null; closingNote: string | null; signOff: string }
}

const GREETING = "Hello, thank you for your interest in Merrion Gold."
const EMAIL_THANKS = "Thank you for your interest in Merrion Gold."


type Line = TradeCartResponse["lines"][number]

const pct = (line: Line) => `${line.percent.toFixed(2)}%`
const bold = (value: string) => `*${value}*`

type Cart = MessageInput["cart"]

/** One "€3,500/oz" per metal quoted. */
const spotFigures = (cart: Cart) =>
    (cart.spots ?? [cart]).map(({ metalType, spot }) => ({ metal: metalType.toLowerCase(), figure: `${formatSpot(metalType, spot)}/oz` }))

/** `wrap` bolds each figure in whichever markup the channel uses. */
const spotSentence = (cart: Cart, wrap: (value: string) => string = (v) => v) => {
    const figures = spotFigures(cart)
    if (figures.length === 1) return `based on the current spot price of ${wrap(figures[0]!.figure)}`
    const named = figures.map(({ metal, figure }) => `${metal} ${wrap(figure)}`)
    return `based on the current spot prices of ${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}`
}

const BUYBACK_CLOSING =
    "If you would like to go ahead, we can arrange an appointment for you to bring the product along with photo ID. After testing and confirming the final price, we would send the funds to your bank account after no more than 10 working days depending on the amount."

/**
 * The customer's chosen product line for one item on both sides, always in
 * Price-then-Buyback order regardless of which side the clerk is quoting.
 */
interface Row {
    name: string
    quantity: number
    price?: Line
    buyback?: Line
}

function buildRows({ cart, otherCart, transactionType }: Pick<MessageInput, "cart" | "otherCart" | "transactionType">): Row[] {
    const priceCart = transactionType === "buying" ? cart : otherCart
    const buybackCart = transactionType === "buying" ? otherCart : cart

    return cart.lines.map((line, index) => ({
        name: line.product,
        quantity: line.quantity,
        price: priceCart?.lines[index],
        buyback: buybackCart?.lines[index],
    }))
}

/** WhatsApp bullet: "Name: €3,800 - 3.50%", per side, joined with " | " when both are shown. */
function whatsappBullet(row: Row): string {
    const qty = row.quantity > 1 ? ` (× ${row.quantity})` : ""
    const part = (label: string, line: Line, both: boolean) => {
        const amount = row.quantity > 1 ? `${formatPrice(line.unitPrice)} each, ${formatPrice(line.lineTotal)}` : formatPrice(line.unitPrice)
        return `${both ? `${label} ` : ""}${bold(amount)} - ${bold(pct(line))}`
    }
    const both = Boolean(row.price && row.buyback)
    const parts = [row.price && part("Price", row.price, both), row.buyback && part("Buyback", row.buyback, both)].filter(Boolean)
    return `* ${row.name}${qty}: ${parts.join(" | ")}`
}

/** The first line's greeting. A company opening from Settings still names the customer. */
function whatsappGreeting(opening: string | null | undefined, who: string | null): string {
    const own = opening?.trim()
    if (!who) return own || GREETING
    if (!own) return GREETING.replace("Hello,", () => `Hello ${who},`)
    const hello = /^(hello|hi)( there)?,/i
    return hello.test(own) ? own.replace(hello, (_, word: string) => `${word} ${who},`) : `Hello ${who},\n\n${own}`
}

/**
 * Customer-facing reply for a price enquiry. The wording of the "Price"
 * (customer buying) WhatsApp message is the owner's own template; the
 * in-stock variant and the email's process paragraph are adaptations of it,
 * so those should be read once by the owner before staff rely on them.
 */
export function buildCustomerMessage(input: MessageInput): { text: string; html?: string } {
    const { channel, transactionType, inStock, cart, otherCart, wording } = input
    const signOff = wording?.signOff.trim() || null
    const closingNote = wording?.closingNote?.trim() || null
    const who = input.customer?.trim() || null
    const many = cart.lines.length > 1
    const isPrice = transactionType === "buying"
    const rows = buildRows(input)
    // We do not sell scrap, so it only ever appears on the Buyback side.
    const scrap = isPrice ? [] : (cart.scrap ?? [])
    const scrapTotal = scrap.length ? formatPrice(sumWithScrap(cart.totalPrice, scrap)) : null

    const priceProcess = (formal: boolean) => {
        const stock = inStock
            ? `${many ? "The products are" : "The product is"} currently in stock, so we can arrange for you to collect ${formal ? "your order" : "the order"} as soon as payment is received.`
            : `As ${many ? "the products are" : "the product is"} not currently in stock, we would need to order ${many ? "them" : "it"} for you, but you can still purchase at the current price and collect after 4 to 6 weeks if not sooner.`

        return formal
            ? `Should you wish to proceed, please reply to confirm the items and quantities you would like and we will send you a live quote together with our bank details. Once your payment is received, we lock the price for you. ${stock}`
            : `If you want to go ahead with the purchase I can send you a live quote with our bank details. Once payment is received, we would lock the price for you and arrange for you to collect the order.\n${stock}`
    }

    if (channel === "whatsapp") {
        const closing = isPrice ? priceProcess(false) : BUYBACK_CLOSING
        const opening = otherCart
            ? "Here are our current prices for the requested items"
            : isPrice
              ? "Here are some prices for the requested items"
              : "Here are our current buyback prices for the requested items"

        return {
            text: [
                `${whatsappGreeting(wording?.opening, who)} ${opening}, ${spotSentence(cart, bold)}:`,
                "",
                ...rows.map(whatsappBullet),
                ...scrap.map((line) => `* ${scrapName(line)}: ${otherCart && rows.length ? "Buyback " : ""}${bold(formatPrice(line.value))}`),
                ...(scrapTotal ? ["", `Total buyback: ${bold(scrapTotal)}`] : []),
                "",
                closing,
                ...(closingNote ? ["", closingNote] : []),
                ...(signOff ? ["", signOff] : []),
            ].join("\n"),
        }
    }

    // ── Email ───────────────────────────────────────────────────────────────
    // A quantity column and a totals column only earn their place when the
    // customer asked for more than one of something.
    const showQty = rows.some((row) => row.quantity > 1)

    const headers = ["Item"]
    if (showQty) headers.push("Qty")
    const sideHeaders = (label: string, percentLabel: string) => {
        headers.push(showQty ? `${label} (each)` : label)
        if (showQty) headers.push(`${label} total`)
        headers.push(percentLabel)
    }
    if (rows[0]?.price) sideHeaders("Price", "Premium")
    if (rows[0]?.buyback) sideHeaders("Buyback", "Discount")
    // Scrap alone has no percentage to show.
    else if (scrap.length) headers.push("Buyback")

    const tableRows = rows.map((row) => {
        const cells = [row.name]
        if (showQty) cells.push(String(row.quantity))
        for (const line of [row.price, row.buyback]) {
            if (!line) continue
            cells.push(formatPrice(line.unitPrice))
            if (showQty) cells.push(formatPrice(line.lineTotal))
            cells.push(pct(line))
        }
        return cells
    })
    for (const line of scrap) {
        const cells = [scrapName(line)]
        if (showQty) cells.push("1")
        if (rows[0]?.price) cells.push("", ...(showQty ? [""] : []), "")
        cells.push(formatPrice(line.value))
        if (rows[0]?.buyback) {
            if (showQty) cells.push(formatPrice(line.value))
            cells.push("")
        }
        tableRows.push(cells)
    }

    const intro = `${wording?.opening?.trim() || EMAIL_THANKS} Please find below the prices for the items you asked about, ${spotSentence(cart)}. Prices move with the market and are shown in euro.`
    const introHtml = spotFigures(cart).reduce(
        (html, { figure }) => html.replace(escapeHtml(figure), () => `<strong>${escapeHtml(figure)}</strong>`),
        escapeHtml(intro),
    )
    const closing = isPrice ? priceProcess(true) : BUYBACK_CLOSING

    const text = [
        `Dear ${who ?? "Customer"},`,
        "",
        intro,
        "",
        [headers, ...tableRows].map((cells) => cells.join("\t")).join("\n"),
        "",
        ...(scrapTotal ? [`Total buyback: ${scrapTotal}`, ""] : []),
        closing,
        ...(closingNote ? ["", closingNote] : []),
        "",
        ...(signOff ? signOff.split("\n") : ["Kind regards,", "Merrion Gold"]),
    ].join("\n")

    const paragraph = (value: string) => `<p style="margin:0 0 12px;">${escapeHtml(value)}</p>`

    const html = `<div style="font-family:sans-serif;font-size:14px;">
${paragraph(`Dear ${who ?? "Customer"},`)}
<p style="margin:0 0 12px;">${introHtml}</p>
${renderHtmlTable(headers, tableRows, (i) => i > 0 && !(showQty && i === 1))}
${scrapTotal ? `${paragraph(`Total buyback: ${scrapTotal}`)}\n` : ""}${paragraph(closing)}
${closingNote ? `<p style="margin:0 0 12px;">${closingNote.split("\n").map(escapeHtml).join("<br>")}</p>` : ""}${
        signOff
            ? `<p style="margin:0;">${signOff.split("\n").map(escapeHtml).join("<br>")}</p>`
            : `${paragraph("Kind regards,")}\n<p style="margin:0;">Merrion Gold</p>`
    }
</div>`

    return { text, html }
}
