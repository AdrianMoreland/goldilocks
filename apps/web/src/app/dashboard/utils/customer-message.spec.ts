import { describe, expect, it } from "vitest"
import { buildCustomerMessage } from "./customer-message"

const cart = {
    metalType: "GOLD",
    spot: 3600,
    lines: [{ product: "1oz Gold Bar", quantity: 1, unitPrice: 3800, lineTotal: 3800, percent: 5.5 }],
} as never

describe("buildCustomerMessage wording", () => {
    it("keeps the built-in text when no wording is given", () => {
        const { text } = buildCustomerMessage({ channel: "whatsapp", transactionType: "buying", inStock: true, cart })
        expect(text.startsWith("Hello, thank you for your interest in Merrion Gold.")).toBe(true)
        const email = buildCustomerMessage({ channel: "email", transactionType: "buying", inStock: true, cart })
        expect(email.text.endsWith("Kind regards,\nMerrion Gold")).toBe(true)
    })

    it("uses the company opening, adds the closing note and ends with the sign-off", () => {
        const wording = { opening: "Hi, Maeve from Merrion Gold here.", closingNote: "Prices hold for 15 minutes.", signOff: "Thanks,\nMaeve" }
        const { text } = buildCustomerMessage({ channel: "whatsapp", transactionType: "buying", inStock: true, cart, wording })
        expect(text.startsWith("Hi, Maeve from Merrion Gold here. Here are some prices")).toBe(true)
        expect(text.endsWith("Prices hold for 15 minutes.\n\nThanks,\nMaeve")).toBe(true)

        const email = buildCustomerMessage({ channel: "email", transactionType: "buying", inStock: true, cart, wording })
        expect(email.text).toContain("Hi, Maeve from Merrion Gold here. Please find below")
        expect(email.text.endsWith("Prices hold for 15 minutes.\n\nThanks,\nMaeve")).toBe(true)
        expect(email.html).toContain("Thanks,<br>Maeve")
        expect(email.html).not.toContain("Kind regards,")
    })

    it("escapes the sign-off in the email HTML", () => {
        const wording = { opening: null, closingNote: null, signOff: "<b>Maeve</b>" }
        const { html } = buildCustomerMessage({ channel: "email", transactionType: "buying", inStock: true, cart, wording })
        expect(html).toContain("&lt;b&gt;Maeve&lt;/b&gt;")
    })
})

describe("buildCustomerMessage customer name", () => {
    const whatsapp = (opening: string, customer?: string) =>
        buildCustomerMessage({
            channel: "whatsapp",
            transactionType: "buying",
            inStock: true,
            cart,
            customer,
            wording: { opening, closingNote: null, signOff: "" },
        }).text

    it("is kept alongside a company opening", () => {
        expect(whatsapp("Good morning from the desk.", "Jane")).toMatch(/^Hello Jane,\n\nGood morning from the desk\. Here are/)
        expect(whatsapp("Hi there, thanks for asking.", "Jane")).toMatch(/^Hi Jane, thanks for asking\./)
    })

    it("leaves the company opening as it is with no customer", () => {
        expect(whatsapp("Hello, thanks for asking.")).toMatch(/^Hello, thanks for asking\. Here are/)
    })
})

describe("a list with several metals", () => {
    const line = (product: string) => ({ productId: 1, product, sku: "S", weight: 31, quantity: 1, percent: 5, unitPrice: 100, lineTotal: 100 })
    const cart = {
        metalType: "GOLD" as const,
        transactionType: "buying" as const,
        spot: 3500,
        spots: [{ metalType: "GOLD" as const, spot: 3500 }, { metalType: "SILVER" as const, spot: 31 }],
        lines: [line("Gold 1oz Bar"), line("1kg Silver Bar")],
        totalWeight: 62,
        averagePerGram: 3,
        totalPrice: 200,
    }

    it.each(["whatsapp", "email"] as const)("names every line and each metal's spot by %s", (channel) => {
        const { text, html } = buildCustomerMessage({ channel, transactionType: "buying", inStock: true, cart })
        for (const copied of [text, html ?? text]) {
            expect(copied).toContain("Gold 1oz Bar")
            expect(copied).toContain("1kg Silver Bar")
            expect(copied).toMatch(/current spot prices of gold .*3,500.*\/oz.* and silver .*31.*\/oz/)
        }
    })
})
