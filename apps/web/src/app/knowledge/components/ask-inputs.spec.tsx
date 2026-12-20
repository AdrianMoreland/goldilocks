import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AskRequestSchema, type AiMode } from "@goldilocks/shared-types"
import { buildAskRequest } from "@/hooks/use-ai-assistant.hook"
import { AskInputs, CUSTOMER_MESSAGE_LABEL, STAFF_NOTES_LABEL, STAFF_NOTES_PLACEHOLDER } from "./ask-inputs"
import { submissionFor } from "./ask-submission"

// F-56: Email and WhatsApp drafts take the customer's message and the staff member's notes as two fields, and both
// entry points (the Assistant page and the docked panel) send the same request structure.

const html = (mode: AiMode, variant: "page" | "dock" = "page") =>
    renderToString(<AskInputs mode={mode} question="" notes="" onQuestion={() => {}} onNotes={() => {}} onSubmit={() => {}} placeholder="Paste here" variant={variant} />).replaceAll(
        "<!-- -->",
        "",
    )

const MESSAGE = "Hi, do you have 1oz Britannias?\nMary"
const NOTES = "Not in stock, order from supplier, about four weeks."

describe("AskInputs", () => {
    it.each(["email", "whatsapp"] as const)("shows two labelled boxes for a %s draft, the notes with the agreed placeholder", (mode) => {
        for (const variant of ["page", "dock"] as const) {
            const out = html(mode, variant)
            expect(out).toContain(CUSTOMER_MESSAGE_LABEL)
            expect(out).toContain(STAFF_NOTES_LABEL)
            expect(out).toContain(STAFF_NOTES_PLACEHOLDER)
            expect(out).toContain('maxLength="1000"')
            expect(out.match(/<textarea/g)).toHaveLength(2)
        }
        expect(STAFF_NOTES_PLACEHOLDER).toBe(
            "Add any instructions or context for the reply. For example, stock availability, ordering timeframe, payment procedure or anything else the customer needs to know.",
        )
    })

    it("keeps a single question box for procedures, with no notes", () => {
        for (const variant of ["page", "dock"] as const) {
            const out = html("procedures", variant)
            expect(out).not.toContain(STAFF_NOTES_LABEL)
            expect(out).not.toContain(CUSTOMER_MESSAGE_LABEL)
            expect(out.match(/<textarea/g)).toHaveLength(1)
        }
    })
})

describe("submissionFor and buildAskRequest", () => {
    it("sends the message and the notes as two separate fields for a draft", () => {
        const body = buildAskRequest(submissionFor({ mode: "email", question: MESSAGE, notes: `  ${NOTES}  ` }))
        expect(body).toEqual({ question: MESSAGE, mode: "email", staffNotes: NOTES, spotOverrides: undefined })
        expect(AskRequestSchema.safeParse(body).success).toBe(true)
    })

    it("sends no notes field when the notes are empty or blank, the same body an older client sent", () => {
        for (const notes of ["", "   \n "]) {
            const body = buildAskRequest(submissionFor({ mode: "whatsapp", question: MESSAGE, notes }))
            expect(body).toEqual({ question: MESSAGE, mode: "whatsapp", spotOverrides: undefined })
            expect("staffNotes" in body).toBe(false)
        }
    })

    it("never sends notes with a procedures question, even when notes were typed before switching mode", () => {
        const submission = submissionFor({ mode: "procedures", question: "When is ID needed?", notes: NOTES })
        expect(submission).toEqual({ question: "When is ID needed?", mode: "procedures" })
        // And buildAskRequest drops them again if a caller passes them anyway.
        const body = buildAskRequest({ ...submission, staffNotes: NOTES })
        expect(body).not.toHaveProperty("staffNotes")
        expect(AskRequestSchema.safeParse(body).success).toBe(true)
    })

    it("names the procedure for a question asked from one, and never touches a pasted message", () => {
        expect(buildAskRequest(submissionFor({ mode: "procedures", question: "Who signs?", notes: "", about: "Collections" })).question).toBe("About “Collections”: Who signs?")
        expect(buildAskRequest(submissionFor({ mode: "email", question: MESSAGE, notes: NOTES, about: "Collections" })).question).toBe(MESSAGE)
    })

    it("gives the page and the docked panel the same request for the same input", () => {
        // The page passes no procedure; the panel passes the one it was opened from (none here).
        const fromPage = buildAskRequest(submissionFor({ mode: "email", question: MESSAGE, notes: NOTES }), { GOLD: 3000 } as never)
        const fromDock = buildAskRequest(submissionFor({ mode: "email", question: MESSAGE, notes: NOTES, about: undefined }), { GOLD: 3000 } as never)
        expect(fromDock).toEqual(fromPage)
    })
})

describe("entry point wiring", () => {
    const source = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")

    it.each([
        ["the Assistant page", "../../assistant/assistant-page.tsx"],
        ["the docked panel", "./assistant-panel.tsx"],
    ])("%s renders the shared inputs and sends what submissionFor builds", (_name, path) => {
        const file = source(path)
        expect(file).toMatch(/<AskInputs\b/)
        expect(file).toMatch(/submissionFor\(\{ mode, question: draft, notes/)
        expect(file).toMatch(/assistant\.send\(submission\)/)
        // No entry point builds its own request body.
        expect(file).not.toMatch(/\bask\(\{/)
    })
})
