import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { DOCUMENT_KIND_LABEL } from "@goldilocks/shared-types"
import type { CertificateDraft } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { parseNumber, readinessIssues, setProduct } from "./certificate-form"
import type { CertificateFound } from "./merge-imports"
import { ReviewLayout } from "./review-layout"

const FAMILY_LABEL = { GOLD_COIN: "Gold coin", GOLD_BAR: "Gold bar", SILVER_COIN: "Silver coin", SILVER_BAR: "Silver bar" } as const
const selectClass = "border-input bg-background h-9 rounded-md border px-2 text-sm"

/** Number the user is typing: kept as text so "999." and "999," survive until it is a number. */
function NumberField({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
    const [text, setText] = useState(value === null ? "" : String(value))
    return (
        <div className="space-y-1">
            <Label className="text-xs">{label}</Label>
            <Input
                className={value === null ? "border-amber-500" : undefined}
                inputMode="decimal"
                value={text}
                onChange={(e) => {
                    setText(e.target.value)
                    onChange(parseNumber(e.target.value))
                }}
            />
        </div>
    )
}

export function CertificateReview({ found, onChange, onDone }: { found: CertificateFound; onChange: (found: CertificateFound) => void; onDone: () => void }) {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const draft = found.draft
    const setDraft = (next: CertificateDraft) => onChange({ ...found, draft: next })
    const issues = readinessIssues(draft)

    const make = useMutation({
        mutationFn: () => api.makeCertificate(draft),
        onSuccess: ({ blob, filename }) => {
            downloadBlob(filename, blob)
            void queryClient.invalidateQueries({ queryKey: queryKeys.documents.list })
            toast.success("Verification statement made.")
            onDone()
        },
    })

    return (
        <ReviewLayout
            aside={
                <>
                    <h2 className="text-sm font-semibold">Verification statement</h2>
                    <p className="text-muted-foreground text-sm">
                        From {draft.invoiceRefs.join(", ")} · {draft.products.length} {draft.products.length === 1 ? "product" : "products"}
                    </p>
                    {issues.length > 0 && (
                        <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                            {issues.map((t) => (
                                <li key={t}>{t}</li>
                            ))}
                        </ul>
                    )}
                    <Button className="w-full" disabled={issues.length > 0 || make.isPending} onClick={() => make.mutate()}>
                        {make.isPending ? "Making the PDF..." : "Make PDF"}
                    </Button>
                    <Button className="w-full" variant="outline" onClick={onDone}>
                        Back to documents
                    </Button>
                </>
            }
        >
                {"notes" in found && found.notes.length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                        <p className="font-medium">Read from {found.documentKind ? DOCUMENT_KIND_LABEL[found.documentKind] : "the document"}. Please check:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-5">
                            {found.notes.map((n) => (
                                <li key={n}>{n}</li>
                            ))}
                        </ul>
                    </div>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1">
                        <Label htmlFor="customer-name" className="text-xs">
                            Customer
                        </Label>
                        {draft.customerId === null ? (
                            <Input id="customer-name" value={draft.customerName ?? ""} onChange={(e) => setDraft({ ...draft, customerName: e.target.value })} />
                        ) : (
                            <p className="text-sm font-medium">{found.customerName}</p>
                        )}
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Invoice</Label>
                        <p className="text-sm font-medium">{draft.invoiceRefs.join(", ")}</p>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="verification-date" className="text-xs">
                            Date of verification
                        </Label>
                        <Input id="verification-date" type="date" value={draft.verificationDate} onChange={(e) => setDraft({ ...draft, verificationDate: e.target.value })} />
                    </div>
                </div>

                {draft.products.map((p, i) => (
                    <div key={`${p.name}-${i}`} className="border-border space-y-3 rounded-md border p-3">
                        <p className="text-sm font-medium">
                            {p.name} <span className="text-muted-foreground font-normal">· {FAMILY_LABEL[p.family]}</span>
                        </p>
                        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
                            <NumberField label="Quantity" value={p.quantity} onChange={(n) => n !== null && setDraft(setProduct(draft, i, { quantity: Math.round(n) }))} />
                            <div className="space-y-1">
                                <Label className="text-xs">Unit</Label>
                                <select aria-label="Unit" className={selectClass} value={p.unit} onChange={(e) => setDraft(setProduct(draft, i, { unit: e.target.value as "oz" | "g" }))}>
                                    <option value="oz">Troy ounces</option>
                                    <option value="g">Grams</option>
                                </select>
                            </div>
                            <NumberField label="Weight of one piece" value={p.unitWeight} onChange={(n) => setDraft(setProduct(draft, i, { unitWeight: n }))} />
                            <NumberField label="Purity (per 1000)" value={p.purityPermille} onChange={(n) => setDraft(setProduct(draft, i, { purityPermille: n }))} />
                            <div className="space-y-1">
                                <Label className="text-xs">Mint or refiner</Label>
                                <Input value={p.mint} onChange={(e) => setDraft(setProduct(draft, i, { mint: e.target.value }))} />
                            </div>
                        </div>
                    </div>
                ))}

                <div className="max-w-sm space-y-1">
                    <Label htmlFor="representative" className="text-xs">
                        Authorised representative
                    </Label>
                    <Input id="representative" value={draft.representative} onChange={(e) => setDraft({ ...draft, representative: e.target.value })} />
                </div>

        </ReviewLayout>
    )
}
