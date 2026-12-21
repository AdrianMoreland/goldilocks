import { useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { DOCUMENT_KIND_LABEL, type InvoiceCorrectionState } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { useMyPermissions } from "@/api/permissions.api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { CertificateReview } from "./certificate-review"
import { RecapReview } from "./holdings-recap"
import { CorrectionForm, FollowUps } from "./invoice-correction"
import { mergeCertificate, mergeRecap, type CertificateFound, type RecapFound } from "./merge-imports"
import { PdfDrop } from "./pdf-drop"
import { addToTray, blockReason, collect, refsToItems, type Action, type TrayItem } from "./tray"

type Open = { action: "statement"; found: CertificateFound } | { action: "recap"; found: RecapFound } | { action: "correct"; found: InvoiceCorrectionState }

const ACTIONS: { action: Action; title: string; what: string }[] = [
    { action: "statement", title: "Verification statement", what: "Gold Bullion Verification Statement for the ticked documents." },
    { action: "recap", title: "Holdings recap", what: "What the customer holds, valued at today's spot price." },
    { action: "correct", title: "Correct wording", what: "Product name, serial or a comment on one issued document." },
]

function Problems({ list }: { list: string[] }) {
    return list.map((problem) => (
        <p key={problem} className="text-destructive text-sm">
            {problem}
        </p>
    ))
}

/** Add PDFs or document numbers, tick the ones to use, then choose what to make. */
function NewDocument({ canCorrect }: { canCorrect: boolean }) {
    const api = useDocumentsApi()
    const [tray, setTray] = useState<TrayItem[]>([])
    const [text, setText] = useState("")
    const [open, setOpen] = useState<Open | null>(null)

    /** Only looks at each file: nothing is stored until wording is corrected. */
    const detect = useMutation({
        mutationFn: async (files: File[]) => {
            const problems: string[] = []
            for (const file of files) {
                try {
                    const d = await api.detect(file)
                    setTray((all) => addToTray(all, [{ ref: d.documentNo, file, kind: d.documentKind, customerName: d.customerName, lineCount: d.lineCount, correctable: d.correctable, ticked: true }]))
                } catch (e) {
                    problems.push(`${file.name}: ${e instanceof Error ? e.message : "could not be read."}`)
                }
            }
            return problems
        },
    })

    const prepare = useMutation({
        mutationFn: async (action: Action): Promise<string[]> => {
            const ticked = tray.filter((i) => i.ticked)
            if (action === "correct") {
                const file = ticked[0]?.file
                if (!file) return []
                setOpen({ action, found: await api.uploadInvoice(file) })
                return []
            }
            if (action === "statement") {
                const { found, problems } = await collect<CertificateFound>(
                    ticked.map((i) => ({ label: i.ref, read: () => (i.file ? api.importCertificate(i.file) : api.lookupCertificate(i.ref)) })),
                    mergeCertificate,
                )
                if (found) setOpen({ action, found })
                return problems
            }
            // typed numbers are looked up together, each PDF on its own
            const typed = ticked.filter((i) => !i.file).map((i) => i.ref)
            const sources: { label: string; read: () => Promise<RecapFound> }[] = ticked.flatMap((i) => (i.file ? [{ label: i.ref, read: () => api.importRecap(i.file as File) }] : []))
            if (typed.length) sources.unshift({ label: typed.join(", "), read: () => api.lookupRecap(typed) })
            const { found, problems } = await collect<RecapFound>(sources, mergeRecap)
            if (found) setOpen({ action, found })
            return problems
        },
    })

    const close = () => {
        setOpen(null)
        prepare.reset()
    }

    if (open) {
        return (
            <div className="space-y-3">
                <Problems list={prepare.data ?? []} />
                {open.action === "statement" && <CertificateReview found={open.found} onChange={(found) => setOpen({ action: "statement", found })} onDone={close} />}
                {open.action === "recap" && <RecapReview found={open.found} onChange={(found) => setOpen({ action: "recap", found })} onDone={close} />}
                {open.action === "correct" && (
                    <CorrectionForm key={`${open.found.invoiceNo}-${open.found.version}`} state={open.found} onChanged={(found) => setOpen({ action: "correct", found })} onDone={close} />
                )}
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="space-y-3 pt-6">
                    <PdfDrop label="Documents to read" hint="Drop invoices, sales orders, purchase orders or quotes (up to 5 MB each). Nothing is stored at this step." busy={detect.isPending} onFiles={(files) => detect.mutate(files)} />
                    <Problems list={detect.data ?? []} />
                    <form
                        className="flex max-w-xl gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            setTray((all) => addToTray(all, refsToItems(text)))
                            setText("")
                        }}
                    >
                        <Input aria-label="Invoice numbers" placeholder="No PDF? Invoice numbers, separated by commas" value={text} onChange={(e) => setText(e.target.value)} />
                        <Button type="submit" variant="outline" disabled={!text.trim()}>
                            Add
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {tray.length > 0 && (
                <>
                    <Card>
                        <CardContent className="pt-6">
                            <div className="mb-2 flex items-center justify-between">
                                <h2 className="text-sm font-semibold">Documents</h2>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        setTray([])
                                        prepare.reset()
                                        detect.reset()
                                    }}
                                >
                                    Clear
                                </Button>
                            </div>
                            <ul className="divide-border divide-y">
                                {tray.map((i) => (
                                    <li key={i.ref}>
                                        <label className="flex items-center gap-3 py-2 text-sm">
                                            <input type="checkbox" checked={i.ticked} onChange={() => setTray(tray.map((t) => (t.ref === i.ref ? { ...t, ticked: !t.ticked } : t)))} />
                                            <span className="min-w-0 flex-1">
                                                <span className="font-medium">{i.ref}</span>
                                                {i.customerName ? ` · ${i.customerName}` : ""}
                                                <span className="text-muted-foreground block text-xs">
                                                    {i.kind
                                                        ? `Read as ${DOCUMENT_KIND_LABEL[i.kind]} · ${i.lineCount} ${i.lineCount === 1 ? "line" : "lines"}`
                                                        : "Typed number, looked up in Goldilocks"}
                                                </span>
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>

                    <div className="grid gap-4 md:grid-cols-3">
                        {ACTIONS.filter((a) => a.action !== "correct" || canCorrect).map((a) => {
                            const why = blockReason(a.action, tray)
                            return (
                                <Card key={a.action}>
                                    <CardContent className="space-y-2 pt-6">
                                        <h2 className="text-sm font-semibold">{a.title}</h2>
                                        <p className="text-muted-foreground text-sm">{a.what}</p>
                                        {why && <p className="text-muted-foreground text-xs">{why}</p>}
                                        <Button disabled={why !== null || prepare.isPending || detect.isPending} onClick={() => prepare.mutate(a.action)}>
                                            {prepare.isPending && prepare.variables === a.action ? "Reading..." : "Continue"}
                                        </Button>
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                    <Problems list={prepare.data ?? []} />
                    {prepare.isError && <p className="text-destructive text-sm">{prepare.error.message}</p>}
                </>
            )}
        </div>
    )
}

function History({ canCorrect }: { canCorrect: boolean }) {
    const api = useDocumentsApi()
    const recent = useQuery({ queryKey: queryKeys.documents.list, queryFn: () => api.list() })
    const again = useMutation({
        mutationFn: (id: number) => api.download(id),
        onSuccess: ({ blob, filename }) => downloadBlob(filename, blob),
    })

    return (
        <div className="space-y-4">
            {canCorrect && <FollowUps />}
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

/** Customer documents (PDF): make a new one, or find one already made. */
export function DocumentsContent() {
    const { can } = useMyPermissions()
    const canCorrect = can("documents.correct-invoice")

    return (
        <Tabs defaultValue="new" className="mx-auto w-full max-w-6xl gap-4 p-4 md:p-6">
            <TabsList>
                <TabsTrigger value="new">New document</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>
            {/* kept mounted, so a half-checked document survives a look at the history */}
            <TabsContent value="new" forceMount className="data-[state=inactive]:hidden">
                <NewDocument canCorrect={canCorrect} />
            </TabsContent>
            <TabsContent value="history">
                <History canCorrect={canCorrect} />
            </TabsContent>
        </Tabs>
    )
}
