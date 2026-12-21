import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { DOCUMENT_KIND_LABEL } from "@goldilocks/shared-types"
import type { CertificateDraft, CertificateImportResponse, CertificateLookupResponse } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { useMyPermissions } from "@/api/permissions.api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { parseNumber, readinessIssues, setProduct } from "./certificate-form"
import { HoldingsRecap } from "./holdings-recap"
import { InvoiceCorrection } from "./invoice-correction"

const FAMILY_LABEL = { GOLD_COIN: "Gold coin", GOLD_BAR: "Gold bar", SILVER_COIN: "Silver coin", SILVER_BAR: "Silver bar" } as const
const selectClass = "border-input bg-background h-9 rounded-md border px-2 text-sm"

/** Number the user is typing: kept as text so "999." and "999," survive until it is a number. */
function NumberField({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
    const [text, setText] = useState(value === null ? "" : String(value))
    return (
        <div className="space-y-1">
            <Label className="text-xs">{label}</Label>
            <Input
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

function ReviewForm({ found, onDone }: { found: CertificateLookupResponse | CertificateImportResponse; onDone: () => void }) {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const [draft, setDraft] = useState<CertificateDraft>(found.draft)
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
        <Card>
            <CardContent className="space-y-5 pt-6">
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
                        <div className="grid gap-3 sm:grid-cols-5">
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

                {issues.length > 0 && (
                    <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                        {issues.map((t) => (
                            <li key={t}>{t}</li>
                        ))}
                    </ul>
                )}
                <div className="flex gap-2">
                    <Button disabled={issues.length > 0 || make.isPending} onClick={() => make.mutate()}>
                        {make.isPending ? "Making the PDF..." : "Make PDF"}
                    </Button>
                    <Button variant="outline" onClick={onDone}>
                        Cancel
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}

/** Customer documents. Today: the Gold Bullion Verification Statement, drafted from an invoice number and reviewed here before the PDF is made. */
export function DocumentsContent() {
    const api = useDocumentsApi()
    const { can } = useMyPermissions()
    const [ref, setRef] = useState("")
    const [found, setFound] = useState<CertificateLookupResponse | CertificateImportResponse | null>(null)
    const fileInput = useRef<HTMLInputElement>(null)

    const lookup = useMutation({ mutationFn: (r: string) => api.lookupCertificate(r), onSuccess: setFound })
    const importPdf = useMutation({ mutationFn: (file: File) => api.importCertificate(file), onSuccess: setFound })
    const recent = useQuery({ queryKey: queryKeys.documents.list, queryFn: () => api.list() })
    const again = useMutation({
        mutationFn: (id: number) => api.download(id),
        onSuccess: ({ blob, filename }) => downloadBlob(filename, blob),
    })

    return (
        <div className="mx-auto w-full max-w-6xl space-y-4 p-4 md:p-6">
            <Card>
                <CardContent className="space-y-3 pt-6">
                    <h2 className="text-sm font-semibold">Verification statement</h2>
                    <form
                        className="flex max-w-md gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            setFound(null)
                            if (ref.trim()) lookup.mutate(ref.trim())
                        }}
                    >
                        <Input aria-label="Invoice number" placeholder="Invoice number" value={ref} onChange={(e) => setRef(e.target.value)} />
                        <Button type="submit" disabled={!ref.trim() || lookup.isPending}>
                            {lookup.isPending ? "Looking..." : "Find invoice"}
                        </Button>
                    </form>
                    <p className="text-muted-foreground text-xs">Type the invoice number. The statement is filled in from that invoice; check it, then make the PDF.</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                            ref={fileInput}
                            type="file"
                            accept="application/pdf,.pdf"
                            className="hidden"
                            aria-label="Invoice or sales order PDF"
                            onChange={(e) => {
                                const file = e.target.files?.[0]
                                e.target.value = ""
                                if (!file) return
                                setFound(null)
                                importPdf.mutate(file)
                            }}
                        />
                        <Button type="button" variant="outline" disabled={importPdf.isPending} onClick={() => fileInput.current?.click()}>
                            {importPdf.isPending ? "Reading the PDF..." : "Import a PDF"}
                        </Button>
                        <span className="text-muted-foreground text-xs">For an invoice or sales order that is not in Goldilocks. The file is read, not stored.</span>
                    </div>
                    {importPdf.isError && <p className="text-sm text-red-600">{importPdf.error.message}</p>}
                </CardContent>
            </Card>

            <HoldingsRecap />

            {can("documents.correct-invoice") && <InvoiceCorrection />}

            {found && <ReviewForm key={found.draft.invoiceRefs.join()} found={found} onDone={() => setFound(null)} />}

            <Card>
                <CardContent className="pt-6">
                    <h2 className="mb-3 text-sm font-semibold">Recent documents</h2>
                    {!recent.data?.documents.length ? (
                        <p className="text-muted-foreground py-6 text-center text-sm">{recent.isLoading ? "Loading..." : "No documents made yet."}</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Made</TableHead>
                                    <TableHead>Invoice</TableHead>
                                    <TableHead>By</TableHead>
                                    <TableHead />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recent.data.documents.map((d) => (
                                    <TableRow key={d.id}>
                                        <TableCell>{new Date(d.createdAt).toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                                        <TableCell>{d.invoiceRefs.join(", ")}</TableCell>
                                        <TableCell>{d.createdBy}</TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" variant="outline" disabled={again.isPending || (d.kind !== "CERTIFICATE" && d.kind !== "RECAP")} onClick={() => again.mutate(d.id)}>
                                                Download
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
