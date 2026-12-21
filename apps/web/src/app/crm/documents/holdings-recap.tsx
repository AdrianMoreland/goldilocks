import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { RecapLookupResponse, RecapLotCandidate } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import { buildRecapReady, recapIssues, setLot, toggleLot } from "./recap-form"

const today = () => new Date().toISOString().slice(0, 10)

/** Invoice numbers typed with commas, spaces or new lines. */
const splitRefs = (text: string) => [...new Set(text.split(/[\s,;]+/).map((r) => r.trim()).filter(Boolean))]

function Review({ found, onDone }: { found: RecapLookupResponse; onDone: () => void }) {
    const api = useDocumentsApi()
    const queryClient = useQueryClient()
    const [lots, setLots] = useState<RecapLotCandidate[]>(found.lots)
    const [spot, setSpot] = useState("")
    const issues = recapIssues(lots, spot)
    const ready = buildRecapReady(found, lots, spot, today())

    const make = useMutation({
        mutationFn: () => {
            if (!ready) throw new Error("The recap is not ready.")
            return api.makeRecap(ready)
        },
        onSuccess: ({ blob, filename }) => {
            downloadBlob(filename, blob)
            void queryClient.invalidateQueries({ queryKey: queryKeys.documents.list })
            toast.success("Holdings recap made.")
            onDone()
        },
    })

    return (
        <Card>
            <CardContent className="space-y-5 pt-6">
                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1">
                        <Label className="text-xs">Customer</Label>
                        <p className="text-sm font-medium">{found.customerName}</p>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Currency</Label>
                        <p className="text-sm font-medium">{found.currency}</p>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="recap-spot" className="text-xs">
                            Spot price per troy oz today
                        </Label>
                        <Input id="recap-spot" inputMode="decimal" value={spot} onChange={(e) => setSpot(e.target.value)} />
                    </div>
                </div>

                {lots.length === 0 && <p className="text-muted-foreground text-sm">Those invoices have no gold or silver purchases.</p>}
                {lots.map((l) => (
                    <div key={l.key} className="border-border space-y-2 rounded-md border p-3">
                        <label className="flex items-center gap-2 text-sm font-medium">
                            <input type="checkbox" checked={l.included} onChange={() => setLots(toggleLot(lots, l.key))} aria-label={`Include ${l.name}`} />
                            {l.name} <span className="text-muted-foreground font-normal">· {l.invoiceRef} · {l.qty} pcs</span>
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

                {issues.length > 0 && (
                    <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                        {issues.map((t) => (
                            <li key={t}>{t}</li>
                        ))}
                    </ul>
                )}
                {make.isError && <p className="text-sm text-red-600">{make.error.message}</p>}
                <div className="flex gap-2">
                    <Button disabled={!ready || make.isPending} onClick={() => make.mutate()}>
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

/** Holdings recap: find a customer's purchases by invoice numbers, approve the lines, type today's spot, make the PDF. */
export function HoldingsRecap() {
    const api = useDocumentsApi()
    const [text, setText] = useState("")
    const [found, setFound] = useState<RecapLookupResponse | null>(null)
    const lookup = useMutation({ mutationFn: (refs: string[]) => api.lookupRecap(refs), onSuccess: setFound })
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
                    <p className="text-muted-foreground text-xs">All invoices must belong to one customer. Approve the purchases to include, type today&apos;s spot price, then make the PDF.</p>
                    {lookup.isError && <p className="text-sm text-red-600">{lookup.error.message}</p>}
                </CardContent>
            </Card>
            {found && <Review key={found.lots.map((l) => l.key).join()} found={found} onDone={() => setFound(null)} />}
        </>
    )
}
