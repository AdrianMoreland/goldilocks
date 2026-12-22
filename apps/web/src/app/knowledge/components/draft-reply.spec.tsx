import { renderToString } from "react-dom/server"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it } from "vitest"
import type { AskResponse } from "@goldilocks/shared-types"
import type { KnowledgeLibrary } from "../utils/library"
import { ExchangeView } from "./assistant-panel"
import { AskInputs } from "./ask-inputs"
import { pillLabel, splitNotes, staffPills } from "./draft-notes"

const NOTES = "- Customer wants two **1oz Krugerrands**.\n- Prices used: €3,567 each, taken 11:00.\n  Two coins, no discount.\n- Stock conflict: the system shows it in stock, your notes say it is not."
const MESSAGE = "Hello,\n\nTwo coins are €7,134."
const library = { bySlug: new Map(), resolveLink: () => null } as unknown as KnowledgeLibrary

const RESPONSE = {
    status: "answered",
    answer: MESSAGE,
    citations: [{ slug: "payment", anchor: "fees", title: "Payment", heading: "Fees" }],
    notes: NOTES,
    warnings: ["€7,134 was not given by a price lookup. Check it before relying on it."],
    toolsUsed: [],
    spotNote: { tone: "healthy", message: "The spot price seems healthy (taken 11:00)" },
    questionId: null,
} as unknown as AskResponse

const html = (response: AskResponse, mode: "email" | "whatsapp" | "procedures" = "whatsapp") =>
    renderToString(
        <MemoryRouter>
            <ExchangeView exchange={{ id: 1, mode, question: "Price?", response }} library={library} onNavigate={() => {}} />
        </MemoryRouter>,
    ).replaceAll("<!-- -->", "")

describe("splitNotes", () => {
    it("gives one item per bullet or paragraph, and keeps indented lines with their bullet", () => {
        expect(splitNotes(NOTES)).toHaveLength(3)
        expect(splitNotes(NOTES)[1]).toContain("no discount")
        expect(splitNotes("First.\n\nSecond line\ngoes on.\n1. Third\n  - sub")).toEqual(["First.", "Second line\ngoes on.", "Third\n  - sub"])
        expect(splitNotes("- a\n\n  still a\n- b")).toEqual(["a\n  still a", "b"])
        expect(splitNotes("  \n")).toEqual([])
    })
})

describe("staffPills", () => {
    it("labels a pill with the words before a colon, or the plain text of the line", () => {
        expect(pillLabel("**Prices used:** €3,567 each")).toBe("Prices used")
        expect(pillLabel("Customer wants *two* coins [[pricing#vat]].")).toBe("Customer wants two coins")
        expect(pillLabel("Payment and ID follow [[payment#fees]] and [[collection#id]].")).toBe("Payment and ID follow")
        expect(pillLabel("Taken at 11:00 today")).toBe("Taken at 11:00 today")
    })

    it("puts what needs a check first, and does not mark an ordinary reminder", () => {
        const pills = staffPills({ ...RESPONSE, notes: `${NOTES}\n- Check the price is still current before sending.` })
        expect(pills.map((pill) => pill.needsCheck)).toEqual([true, true, false, false, false, false])
        expect(pills[0].kind).toBe("warning")
        expect(pills[1].label).toBe("Stock conflict")
    })

    it.each([
        "Taken out of the reply: The lookup shows it in stock.",
        "The system shows it in stock.",
        "The delivery procedure is not confirmed.",
        "Product not found: 3oz bar.",
        "No product was found for 3oz.",
    ])("marks a note that needs a decision: %s", (note) => {
        expect(staffPills({ warnings: [], spotNote: null, notes: `- ${note}` })[0].needsCheck).toBe(true)
    })

    it("marks a stale or custom spot, not a healthy one", () => {
        for (const tone of ["stale", "custom"] as const) expect(staffPills({ warnings: [], spotNote: { tone, message: "x" }, notes: null })[0].needsCheck).toBe(true)
        expect(staffPills({ warnings: [], spotNote: RESPONSE.spotNote, notes: null })[0].needsCheck).toBe(false)
    })
})

describe("a drafted reply", () => {
    it("keeps the message in its own section, with the notes closed below it", () => {
        const out = html(RESPONSE)
        const message = out.slice(out.indexOf('aria-label="WhatsApp reply to send"'), out.indexOf('aria-label="Notes for you"'))
        expect(message).toContain(MESSAGE)
        expect(message).toContain("2 to check first")
        expect(message).not.toMatch(/Krugerrand|Prices used|healthy|Sources/)
        // Warning, conflict, spot, two notes and the sources: all closed, with no full text on the page yet.
        expect(out.match(/aria-expanded="false"/g)).toHaveLength(6)
        expect(out).not.toContain('aria-expanded="true"')
        expect(out).not.toContain("no discount")
        expect(out).toContain("Sources (1)")
    })

    it("shows no notes box when there is nothing to tell, and no check count", () => {
        const out = html({ ...RESPONSE, notes: null, warnings: [], spotNote: null, citations: [] })
        expect(out).toContain(MESSAGE)
        expect(out).not.toContain("Notes for you")
        expect(out).not.toContain("to check first")
    })

    it("offers no Copy when no reply could be drafted, but still shows the notes", () => {
        const out = html({ ...RESPONSE, status: "refused", answer: "No reply was drafted." })
        expect(out).not.toContain("reply to send")
        expect(out).toContain("Notes for you")
    })

    it("leaves a procedures answer as it was", () => {
        const out = html({ ...RESPONSE, notes: null }, "procedures")
        expect(out).not.toContain("aria-expanded")
        expect(out).toContain("was not given by a price lookup")
        expect(out).toContain("Sections used")
    })
})

describe("input boxes", () => {
    it.each(["page", "dock"] as const)("cap the height of every box and scroll inside (%s)", (variant) => {
        for (const mode of ["email", "whatsapp", "procedures"] as const) {
            const out = renderToString(<AskInputs mode={mode} question="" notes="" onQuestion={() => {}} onNotes={() => {}} onSubmit={() => {}} placeholder="Paste" variant={variant} />)
            const boxes = out.match(/<textarea[^>]*>/g) ?? []
            expect(boxes).toHaveLength(mode === "procedures" ? 1 : 2)
            for (const box of boxes) {
                expect(box).toMatch(/[ "]max-h-\d+/)
                expect(box).toContain("overflow-y-auto")
            }
        }
    })
})
