import { describe, expect, it } from "vitest"
import type { NotebookContact } from "@goldilocks/shared-types"
import { knownContact, takeContact } from "./known-contact"
import type { NoteDraft } from "./note-body"

const contact: NotebookContact = { id: 1, name: "Jane Sample", email: null, phone: "087 123 4567", customerId: null }
const draft: NoteDraft = { text: "", corrections: {}, ticks: {}, status: null, tasks: [] }

describe("knownContact", () => {
    it("offers an earlier record even under the same name, never the note's own", () => {
        expect(knownContact([{ ...contact, id: 2 }, contact], 2)).toEqual(contact)
        expect(knownContact([contact], 1)).toBeUndefined()
    })
})

describe("takeContact", () => {
    it("keeps the note's customer link when the record has none", () => {
        expect(takeContact(draft, contact, 5)).toMatchObject({ contactId: 1, customerId: 5 })
        expect(takeContact(draft, { ...contact, customerId: 7 }, 5).customerId).toBeUndefined()
    })
})
