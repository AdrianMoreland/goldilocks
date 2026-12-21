import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { RecapLotCandidate } from "@goldilocks/shared-types"
import { recapRowCount } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { mergeRecap, type RecapFound as Found } from "./merge-imports"
import { PdfDrop } from "./pdf-drop"
import { useAddPdfs } from "./use-add-pdfs"
import { approvedMetals, recapDrafts, setLot, toggleLot, type Spots } from "./recap-form"

const notesOf = (found: Found): string[] => found.notes ?? []

const today = () => new Date().toISOString().slice(0, 10)

/** Invoice numbers typed with commas, spaces or new lines. */
const splitRefs = (text: string) => [...new Set(text.split(/[\s,;]+/).map((r) => r.trim()).filter(Boolean))]

function Review({ found, onChange, onDone }: { found: Found; onChange: (found: Found) => void; onDone: () => void }) {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const lots = found.lots
    const setLots = (next: RecapLotCandidate[]) => onChange({ ...found, lots: next })
    const [spots, setSpots] = useState<Spots>({})
    const [name, setName] = useState(found.customerName)
    const unlinked = found.customerId === null
    const metals = approvedMetals(lots)
    const { issues, drafts } = recapDrafts(found, lots, spots, today(), name)

    const make = useMutation({
        mutationFn: async () => {
            if (!drafts) throw new Error("The recap is not ready.")
            let left = lots
            for (const draft of drafts) {
                const { blob, filename } = await api.makeRecap(draft)
                downloadBlob(filename, blob)
                // untick what is done, so trying again after a failure does not record it twice
                if (drafts.length > 1) {
                    left = left.map((l) => (l.metal === draft.lots[0]?.metal ? { ...l, included: false } : l))
                    setLots(left)
                }
            }
            return drafts.length
        },
        onSuccess: (made) => {
            toast.success(made > 1 ? `${made} holdings recaps made, one per metal.` : "Holdings recap made.")
            onDone()
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.documents.list }),
    })

    return (
        <Card>
            <CardContent className="space-y-5 pt-6">
                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1">
                        <Label className="text-xs">Customer</Label>
                        {unlinked ? (
                            <Input aria-label="Customer name" value={name} onChange={(e) => setName(e.target.value)} />
                        ) : (
                            <p className="text-sm font-medium">{found.customerName}</p>
                        )}
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Currency</Label>
                        <p className="text-sm font-medium">{found.currency}</p>
                    </div>
                    <div className="space-y-2">
                        {metals.map((m) => (
                            <div key={m} className="space-y-1">
                                <Label htmlFor={`recap-spot-${m}`} className="text-xs">
                                    {metals.length > 1 ? `${m === "GOLD" ? "Gold" : "Silver"} spot` : "Spot price"} per troy oz today
                                </Label>
                                <Input id={`recap-spot-${m}`} inputMode="decimal" value={spots[m] ?? ""} onChange={(e) => setSpots({ ...spots, [m]: e.target.value })} />
                            </div>
                        ))}
                    </div>
                </div>

                {notesOf(found).length > 0 && (
                    <div className="border-border rounded-md border p-3">
                        <p className="mb-1 text-sm font-medium">Check these</p>
                        <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                            {notesOf(found).map((t) => (
                                <li key={t}>{t}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {lots.length === 0 && <p className="text-muted-foreground text-sm">Those invoices have no gold or silver purchases.</p>}
                {[...new Set(lots.map((l) => l.invoiceRef))].map((ref) => (
                    <section key={ref} className="space-y-3" aria-label={`Invoice ${ref}`}>
                        <h3 className="text-sm font-semibold">{ref}</h3>
                        {lots
                            .filter((l) => l.invoiceRef === ref)
                            .map((l) => (
                    <div key={l.key} className="border-border space-y-2 rounded-md border p-3">
                        <label className="flex items-center gap-2 text-sm font-medium">
                            <input type="checkbox" checked={l.included} onChange={() => setLots(toggleLot(lots, l.key))} aria-label={`Include ${l.name}`} />
                            {l.name}{" "}
                            <span className="text-muted-foreground font-normal">
                                · {recapRowCount(l)} {recapRowCount(l) === 1 ? "row" : "rows"}
                                {l.serials.length > 0 ? ` · ${l.serials.join(", ")}` : ""}
                            </span>
                        </label>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label className="text-xs">Fine troy ounces</Label>
                                <Input inputMode="decimal" value={l.fineOz ?? ""} onChange={(e) => setLots(setLot(lots, l.key, { fineOz: e.target.value.replace(",", ".") }))} />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Cost ({found.currency})</Label>
                                <Input inputMode="decimal" value={l.cost ?? ""} onChange={(e) => setLots(setLot(lots, l.key, { cost: e.target.value.replace(",", ".") }))} />
                            </div>
                        </div>
                    </div>
                            ))}
                    </section>
                ))}

                {issues.length > 0 && (
                    <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                        {issues.map((t) => (
                            <li key={t}>{t}</li>
                        ))}
                    </ul>
                )}
                {make.isError && <p className="text-sm text-red-600">{make.error.message}</p>}
                <div className="flex gap-2">
                    <Button disabled={!drafts || make.isPending} onClick={() => make.mutate()}>
                        {make.isPending ? "Making..." : metals.length > 1 ? `Make ${metals.length} PDFs` : "Make PDF"}
                    </Button>
                    <Button variant="outline" onClick={onDone}>
                        Cancel
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}

/** Holdings recap: find a customer's purchases by invoice numbers or from their PDFs, approve the lines, type today's spot, make the PDF. */
export function HoldingsRecap() {
    const api = useDocumentsApi()
    const [text, setText] = useState("")
    const [found, setFound] = useState<Found | null>(null)
    const lookup = useMutation({ mutationFn: (refs: string[]) => api.lookupRecap(refs), onSuccess: setFound })
    const importPdfs = useAddPdfs<Found>(found, (file) => api.importRecap(file), mergeRecap, setFound)
    const refs = splitRefs(text)

    return (
        <>
            <Card>
                <CardContent className="space-y-3 pt-6">
                    <h2 className="text-sm font-semibold">Holdings recap</h2>
                    <form
                        className="flex max-w-xl gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            setFound(null)
                            if (refs.length) lookup.mutate(refs)
                        }}
                    >
                        <Input aria-label="Invoice numbers" placeholder="Invoice numbers, separated by commas" value={text} onChange={(e) => setText(e.target.value)} />
                        <Button type="submit" disabled={refs.length === 0 || lookup.isPending}>
                            {lookup.isPending ? "Looking..." : "Find purchases"}
                        </Button>
                    </form>
                    <p className="text-muted-foreground text-xs">All invoices must belong to one customer. Approve the purchases to include, type today&apos;s spot price, then make the PDF. Gold and silver each get their own PDF and spot price.</p>
                    <PdfDrop
                        label="PDFs for the recap"
                        hint="Drop or choose invoices and sales orders of one customer. Each is added to the recap. Files are read, not stored."
                        busy={importPdfs.isPending}
                        onFiles={(files) => importPdfs.mutate(files)}
                    />
                    {lookup.isError && <p className="text-sm text-red-600">{lookup.error.message}</p>}
                    {importPdfs.data?.map((problem) => (
                        <p key={problem} className="text-sm text-red-600">
                            {problem}
                        </p>
                    ))}
                </CardContent>
            </Card>
            {found && <Review found={found} onChange={setFound} onDone={() => setFound(null)} />}
        </>
    )
}
