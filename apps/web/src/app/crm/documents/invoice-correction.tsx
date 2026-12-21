import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { InvoiceCorrectionState } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { PdfDrop } from "./pdf-drop"
import { buildCorrectionEdits, correctionIssues, type LineDraft } from "./correction-form"

const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" })

function CorrectionForm({ state, onChanged }: { state: InvoiceCorrectionState; onChanged: (next: InvoiceCorrectionState) => void }) {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const [draft, setDraft] = useState<LineDraft[]>(state.lines.map((l) => ({ ...l })))
    const [reason, setReason] = useState("")
    const edits = buildCorrectionEdits(state.lines, draft)
    const issues = correctionIssues(reason, edits)

    const apply = useMutation({
        mutationFn: () => api.applyCorrection(state.invoiceNo, { baseVersion: state.version, reason: reason.trim(), edits }),
        onSuccess: (next) => {
            queryClient.setQueryData(queryKeys.documents.correction(state.invoiceNo), next)
            void queryClient.invalidateQueries({ queryKey: queryKeys.documents.followUps })
            toast.success(`Version ${next.version} saved. Fix it in Business Central too.`)
            onChanged(next)
        },
    })
    const set = (i: number, patch: Partial<LineDraft>) => setDraft(draft.map((l, j) => (j === i ? { ...l, ...patch } : l)))

    return (
        <Card>
            <CardContent className="space-y-4 pt-6">
                <p className="text-sm">
                    <span className="font-medium">{state.invoiceNo}</span>, version {state.version}.{" "}
                    <span className="text-muted-foreground">Only wording can change: product name, serial and a comment. Amounts, VAT, dates and the customer stay as issued.</span>
                </p>
                {!state.sameAsOriginal && (
                    <p className="text-sm text-amber-700">The file you chose is not the one stored for this invoice. The stored version is used.</p>
                )}
                {draft.map((l, i) => (
                    <div key={i} className="border-border grid gap-3 rounded-md border p-3 sm:grid-cols-3">
                        <div className="space-y-1">
                            <Label className="text-xs">Line {i + 1} product</Label>
                            <Input value={l.productName} onChange={(e) => set(i, { productName: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Serial (one per line, same number of lines)</Label>
                            <Textarea className="min-h-9" rows={1} value={l.serial} disabled={state.lines[i]?.serial === ""} onChange={(e) => set(i, { serial: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Comment under the line</Label>
                            <Textarea className="min-h-9" rows={1} value={l.comment} placeholder="For example: Stored in the vault" onChange={(e) => set(i, { comment: e.target.value })} />
                        </div>
                    </div>
                ))}
                <div className="space-y-1">
                    <Label htmlFor="correction-reason" className="text-xs">
                        Why is it being corrected?
                    </Label>
                    <Input id="correction-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
                {apply.error && <p className="text-destructive text-sm">{apply.error.message}</p>}
                {issues.length > 0 && edits.length + reason.length > 0 && <p className="text-muted-foreground text-xs">{issues.join(" ")}</p>}
                <Button disabled={issues.length > 0 || apply.isPending} onClick={() => apply.mutate()}>
                    {apply.isPending ? "Saving..." : "Save corrected version"}
                </Button>

                <div>
                    <h3 className="mb-2 text-sm font-semibold">Versions</h3>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Version</TableHead>
                                <TableHead>Made</TableHead>
                                <TableHead>By</TableHead>
                                <TableHead>Reason</TableHead>
                                <TableHead />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {[...state.versions].reverse().map((v) => (
                                <TableRow key={v.version}>
                                    <TableCell>{v.version === 0 ? "0 (as issued)" : v.version}</TableCell>
                                    <TableCell>{when(v.createdAt)}</TableCell>
                                    <TableCell>{v.createdBy}</TableCell>
                                    <TableCell>{v.reason}</TableCell>
                                    <TableCell className="text-right">
                                        <DownloadVersion invoiceNo={state.invoiceNo} version={v.version} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    )
}

function DownloadVersion({ invoiceNo, version }: { invoiceNo: string; version: number }) {
    const api = useDocumentsApi()
    const get = useMutation({
        mutationFn: () => api.downloadVersion(invoiceNo, version),
        onSuccess: ({ blob, filename }) => downloadBlob(filename, blob),
    })
    return (
        <Button size="sm" variant="outline" disabled={get.isPending} onClick={() => get.mutate()}>
            Download
        </Button>
    )
}

function FollowUps() {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const list = useQuery({ queryKey: queryKeys.documents.followUps, queryFn: () => api.followUps() })
    const done = useMutation({
        mutationFn: (id: number) => api.markFollowUpDone(id),
        onSuccess: (next) => queryClient.setQueryData(queryKeys.documents.followUps, next),
    })
    const items = list.data?.items ?? []
    if (items.length === 0) return null
    return (
        <Card>
            <CardContent className="pt-6">
                <h2 className="mb-3 text-sm font-semibold">To fix in Business Central</h2>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Invoice</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Corrected by</TableHead>
                            <TableHead>Business Central</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.map((f) => (
                            <TableRow key={f.id}>
                                <TableCell>{f.invoiceNo}</TableCell>
                                <TableCell>{f.version}</TableCell>
                                <TableCell>{f.createdBy}</TableCell>
                                <TableCell>{f.state === "BC_DONE" ? `Done by ${f.doneBy ?? ""}${f.doneAt ? `, ${when(f.doneAt)}` : ""}` : "Still to do"}</TableCell>
                                <TableCell className="text-right">
                                    {f.state === "BC_PENDING" && (
                                        <Button size="sm" variant="outline" disabled={done.isPending} onClick={() => done.mutate(f.id)}>
                                            Mark done in BC
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    )
}

/** Correct the wording of an issued invoice. Needs the documents.correct-invoice permission, checked again on the server. */
export function InvoiceCorrection() {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const [states, setStates] = useState<InvoiceCorrectionState[]>([])
    /** One form per document number; a new upload of the same one replaces it. */
    const put = (next: InvoiceCorrectionState) => setStates((all) => (all.some((s) => s.invoiceNo === next.invoiceNo) ? all.map((s) => (s.invoiceNo === next.invoiceNo ? next : s)) : [...all, next]))

    const upload = useMutation({
        mutationFn: async (files: File[]) => {
            const problems: string[] = []
            for (const file of files) {
                try {
                    const next = await api.uploadInvoice(file)
                    queryClient.setQueryData(queryKeys.documents.correction(next.invoiceNo), next)
                    put(next)
                } catch (e) {
                    problems.push(`${file.name}: ${e instanceof Error ? e.message : "could not be read."}`)
                }
            }
            return problems
        },
    })

    return (
        <>
            <Card>
                <CardContent className="space-y-3 pt-6">
                    <h2 className="text-sm font-semibold">Correct an issued invoice or purchase order</h2>
                    <PdfDrop label="Invoice PDFs" hint="Drop or choose one or more." busy={upload.isPending} onFiles={(files) => upload.mutate(files)} />
                    <p className="text-muted-foreground text-xs">
                        Each invoice or purchase order PDF (up to 5 MB) gets its own form below. If you need to change an amount, VAT, date or customer, issue a credit note and a new invoice in Business Central instead. On a purchase order only the product description can be corrected.
                    </p>
                    {upload.isPending && <p className="text-muted-foreground text-sm">Reading the invoice...</p>}
                    {upload.data?.map((problem) => (
                        <p key={problem} className="text-destructive text-sm">
                            {problem}
                        </p>
                    ))}
                </CardContent>
            </Card>
            {states.map((state) => (
                <CorrectionForm key={`${state.invoiceNo}-${state.version}`} state={state} onChanged={put} />
            ))}
            <FollowUps />
        </>
    )
}
