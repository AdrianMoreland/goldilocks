import { NOTEBOOK_STATUSES, type MatchCatalogue, type NotebookContact, type NotebookNoteType, type ParsedNote, type Product } from "@goldilocks/shared-types"
import { Button } from "@/components/ui/button"
import { CardContact } from "./card-contact"
import { controlClass, Field } from "./card-fields"
import { CardProducts, CardTodos } from "./card-items"
import { OrderLinks } from "./links-section"
import { pickStatus, STATUS_LABELS, statusFor, TYPE_LABELS } from "./note-model"
import type { NoteSession, NoteSessionState } from "./note-session"
import { QuoteSection } from "./quote-section"

const PRIVATE_LABELS = { IBAN: "a bank account number", CARD_NUMBER: "a card number", ID_NUMBER: "an ID number" }

const isType = (value: string): value is NotebookNoteType => value in TYPE_LABELS

/** What Goldilocks understood from the text. Everything here can be corrected, and a correction always wins. */
export function NoteCard({
    session,
    state,
    parsed,
    products,
    onShowContact,
    catalogue,
}: {
    catalogue: MatchCatalogue
    session: NoteSession
    state: NoteSessionState
    parsed: ParsedNote
    products: readonly Product[]
    onShowContact: (contact: NotebookContact) => void
}) {
    const type = parsed.type ?? "note"
    const status = statusFor(type, state.draft.status, parsed.missing.length)
    const correct = (values: Record<string, string | null>) =>
        session.change((d) => ({ corrections: { ...d.corrections, ...values } }))
    const suggested = parsed.type === null && state.draft.corrections.type === undefined ? parsed.suggestedType : null

    return (
        <section aria-label="What was understood" className="flex flex-col gap-4">
            <div className="flex gap-2">
                <Field label="Type" className="flex-1">
                    <select
                        className={controlClass}
                        value={type}
                        onChange={(e) => {
                            const next = e.target.value
                            if (isType(next)) correct({ type: next === "note" ? null : next })
                        }}
                    >
                        {Object.entries(TYPE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Status" className="flex-1">
                    <select
                        className={controlClass}
                        value={status}
                        onChange={(e) => {
                            const next = NOTEBOOK_STATUSES[type].find((s) => s === e.target.value)
                            if (next) session.change((d) => pickStatus(d.corrections, type, next))
                        }}
                    >
                        {NOTEBOOK_STATUSES[type].map((value) => (
                            <option key={value} value={value}>
                                {STATUS_LABELS[value]}
                            </option>
                        ))}
                    </select>
                </Field>
            </div>

            {suggested && (
                <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground flex-1">Looks like: {TYPE_LABELS[suggested]}</span>
                    <Button size="sm" variant="outline" onClick={() => correct({ type: suggested })}>
                        Use
                    </Button>
                </div>
            )}

            {parsed.missing.length > 0 && <p className="text-sm font-medium">Still missing: {parsed.missing.join(", ")}</p>}

            {parsed.warnings.map((w) => (
                <p key={`${w.kind}-${w.lineIndex}`} role="alert" className="text-destructive text-sm">
                    Line {w.lineIndex + 1} looks like {PRIVATE_LABELS[w.kind]}. Please remove it: notes are not the place for it.
                </p>
            ))}

            {type !== "task" && <CardContact session={session} state={state} parsed={parsed} onShowContact={onShowContact} />}
            <CardProducts session={session} parsed={parsed} products={products} />

            {type !== "task" && (parsed.products.length > 0 || parsed.payment) && (
                <Field label="Payment">
                    <select className={controlClass} value={parsed.payment ?? ""} onChange={(e) => correct({ payment: e.target.value || null })}>
                        <option value="">Not said</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                    </select>
                </Field>
            )}
            {parsed.payment === "CARD" && <p className="text-muted-foreground text-sm">Card payments carry a 2% fee.</p>}
            {parsed.payment === "CASH" && (
                <p className="text-muted-foreground text-sm">Cash of EUR 10,000 or more needs the extra checks.</p>
            )}

            <OrderLinks session={session} state={state} parsed={parsed} catalogue={catalogue} />
            <QuoteSection session={session} parsed={parsed} />
            <CardTodos session={session} state={state} parsed={parsed} />
        </section>
    )
}
