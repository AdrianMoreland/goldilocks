import { afterEach, describe, expect, it, vi } from "vitest"
import { copyDraft, draftEmailHtml } from "./draft-copy"

const EMAIL = `Subject: Gold prices

Hello Sean,

Thank you for your enquiry. The current prices are:

- 100g Gold Bar: €11,301, 3% premium
- 1oz Gold Maple Leaf: €3,567, 4.5% premium

Both are in stock.

Kind Regards,`

const cells = (html: string, tag: "th" | "td") => [...html.matchAll(new RegExp(`<${tag}(?: [^>]*)?>(.*?)</${tag}>`, "g"))].map((m) => m[1].replace(/<\/?span[^>]*>/g, ""))

describe("draftEmailHtml", () => {
    it("turns the price lines into one table with a coloured header, and keeps every other line", () => {
        const html = draftEmailHtml(EMAIL)
        expect(html.match(/<table/g)).toHaveLength(1)
        expect(html).toContain('bgcolor="#DAAB69"')
        expect(cells(html, "th")).toEqual(["Item", "Price", "Premium"])
        expect(cells(html, "td")).toEqual(["100g Gold Bar", "€11,301", "3%", "1oz Gold Maple Leaf", "€3,567", "4.5%"])
        for (const line of ["Subject: Gold prices", "Hello Sean,", "Both are in stock.", "Kind Regards,"]) expect(html).toContain(line)
        expect(html.indexOf("Thank you")).toBeLessThan(html.indexOf("<table"))
        expect(html.indexOf("Both are in stock")).toBeGreaterThan(html.indexOf("</table>"))
    })

    it("adds quantity and total only when a line has them, and keeps VAT with the price", () => {
        const html = draftEmailHtml("- 1oz Krugerrand: €3,567 each, 4.5% premium (€7,134 for 2)\n- 100g Silver Bar: €165 incl. VAT, 8% premium")
        expect(cells(html, "th")).toEqual(["Item", "Qty", "Price (each)", "Total", "Premium"])
        expect(cells(html, "td")).toEqual(["1oz Krugerrand", "2", "€3,567", "€7,134", "4.5%", "100g Silver Bar", "1", "€165 incl. VAT", "€165 incl. VAT", "8%"])
    })

    it("leaves out the premium for what we pay the customer", () => {
        expect(cells(draftEmailHtml("- 1oz Gold Bar: €3,344"), "th")).toEqual(["Item", "Price"])
    })

    it("never drops or guesses a line it does not recognise, and escapes the text", () => {
        const html = draftEmailHtml("Please bring:\n- photo ID\n- 1oz bar: around €3,500 or so <b>")
        expect(html).not.toContain("<table")
        expect(html).toContain("- photo ID<br>- 1oz bar: around €3,500 or so &lt;b&gt;")
    })
})

describe("copyDraft", () => {
    afterEach(() => vi.unstubAllGlobals())

    const stub = () => {
        const write = vi.fn(async (_items: { data: Record<string, Blob> }[]) => {})
        const writeText = vi.fn(async (_text: string) => {})
        vi.stubGlobal("navigator", { clipboard: { write, writeText } })
        vi.stubGlobal("ClipboardItem", class { data: Record<string, Blob>; constructor(data: Record<string, Blob>) { this.data = data } })
        return { write, writeText }
    }

    it("copies an email as the text on screen plus a table with the same figures", async () => {
        const { write, writeText } = stub()
        await copyDraft(EMAIL, "email")
        const { data } = write.mock.calls[0][0][0]
        expect(await data["text/plain"].text()).toBe(EMAIL)
        const html = await data["text/html"].text()
        expect(html).toContain("<table")
        for (const figure of EMAIL.match(/€[\d,]*\d|[\d.]+%/g)!) expect(html).toContain(figure)
        expect(writeText).not.toHaveBeenCalled()
    })

    it("copies WhatsApp as plain text only", async () => {
        const { write, writeText } = stub()
        await copyDraft("Hi\n- 1oz Gold Bar: €3,532, 3.5% premium", "whatsapp")
        expect(writeText).toHaveBeenCalledWith("Hi\n- 1oz Gold Bar: €3,532, 3.5% premium")
        expect(write).not.toHaveBeenCalled()
    })
})
