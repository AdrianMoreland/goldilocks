import type { NotebookContact } from "@goldilocks/shared-types"
import type { NoteDraft } from "./note-body"

/** One of the person's own earlier records with this phone or email, whatever name it carries. */
export const knownContact = (found: readonly NotebookContact[], ownId: number | undefined) =>
    found.find((c) => c.id !== ownId && c.name)

/** What "Use" puts on the note. A customer link the note already has stays when the record taken has none. */
export function takeContact(draft: NoteDraft, contact: NotebookContact, linkedCustomerId?: number): Partial<NoteDraft> {
    return {
        contactId: contact.id,
        ...(linkedCustomerId && !contact.customerId ? { customerId: linkedCustomerId } : {}),
        corrections: {
            ...draft.corrections,
            name: contact.name,
            ...(contact.email ? { email: contact.email } : {}),
            ...(contact.phone ? { phone: contact.phone } : {}),
        },
    }
}
