import { describe, expect, it } from "vitest"
import { renderHtmlTable } from "./html-table"

describe("renderHtmlTable", () => {
    it("colours the header text as well as its cell, so a paste cannot leave white behind the text", () => {
        const html = renderHtmlTable(["Item", "A & B"], [["1oz Britannia", "€3,595"]], (i) => i > 0)
        const headers = [...html.matchAll(/<th bgcolor="#DAAB69"[^>]*><span style="background:#DAAB69;[^"]*">(.*?)<\/span><\/th>/g)].map((m) => m[1])
        expect(headers).toEqual(["Item", "A &amp; B"])
        expect(html.match(/DAAB69/g)).toHaveLength(6)
    })
})
