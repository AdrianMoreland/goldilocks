import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { RecapLotCandidate } from "@goldilocks/shared-types"
import { isBarLine, parseSpotInput, recapRowCount } from "@goldilocks/shared-types"
import { useDocumentsApi } from "@/api/documents.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { downloadBlob } from "@/lib/download"
import { queryKeys } from "@/lib/query-keys"
import type { RecapFound as Found } from "./merge-imports"
import { ReviewLayout } from "./review-layout"
import { approvedMetals, leftOut, recapDrafts, setLot, setName as setProductName, setRefinery, setSerial, toggleLot, type Spots } from "./recap-form"

const notesOf = (found: Found): string[] => found.notes ?? []

/** The typed spot as it will be used, so a misplaced comma or dot is seen before the PDF is made. */
const spotRead = (typed: string | undefined): string | null => {
    const spot = parseSpotInput(typed ?? "")
    return spot === null ? null : Number(spot).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 6 })
}

const today = () => new Date().toISOString().slice(0, 10)

/** The purchases to approve and today's spot, then the holdings recap. */
export function RecapReview({ found, onChange, onDone }: { found: Found; onChange: (found: Found) => void; onDone: () => void }) {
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
        <ReviewLayout
            aside={
                <>
                    <h2 className="text-sm font-semibold">Holdings recap</h2>
                    <p className="text-muted-foreground text-sm">
                        {[...new Set(lots.map((l) => l.invoiceRef))].join(", ")} · {found.currency}
                    </p>
                    {issues.length > 0 && (
                        <ul className="text-muted-foreground list-disc space-y-0.5 pl-5 text-sm">
                            {issues.map((t) => (
                                <li key={t}>{t}</li>
                            ))}
                        </ul>
                    )}
                    {leftOut(lots).length > 0 && <p className="text-sm text-amber-500">Not in this recap: {leftOut(lots).join(", ")}</p>}
                    {make.isError && <p className="text-destructive text-sm">{make.error.message}</p>}
                    <Button className="w-full" disabled={!drafts || make.isPending} onClick={() => make.mutate()}>
                        {make.isPending ? "Making..." : metals.length > 1 ? `Make ${metals.length} PDFs` : "Make PDF"}
                    </Button>
                    <Button className="w-full" variant="outline" onClick={onDone}>
                        Back to documents
                    </Button>
                </>
            }
        >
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
                                {spotRead(spots[m]) && <p className="text-muted-foreground text-xs">Read as {spotRead(spots[m])}</p>}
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
                            {[l.name, l.refinery].filter(Boolean).join(" · ")}{" "}
                            <span className="text-muted-foreground font-normal">
                                {metals.length > 1 && `· ${l.metal === "GOLD" ? "Gold" : "Silver"} `}
                                · {isBarLine(l) || l.qty <= 1 ? "" : `${l.qty} items in `}
                                {recapRowCount(l)} {recapRowCount(l) === 1 ? "row" : "rows"}
                            </span>
                        </label>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label className="text-xs">Product</Label>
                                <Input aria-label={`Product name, ${l.key}`} maxLength={200} value={l.name} onChange={(e) => setLots(setProductName(lots, l.key, e.target.value))} />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Refinery or mint</Label>
                                <Input aria-label={`Refiner, ${l.key}`} maxLength={60} value={l.refinery} onChange={(e) => setLots(setRefinery(lots, l.key, e.target.value))} />
                            </div>
                        </div>
                        <div className={isBarLine(l) || l.serials.length > 0 ? "space-y-1" : "hidden"}>
                            <Label className="text-xs">Serial numbers, one per bar</Label>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {Array.from({ length: recapRowCount(l) }, (_, i) => (
                                    <Input key={i} aria-label={`Serial ${i + 1}, ${l.key}`} maxLength={60} value={l.serials[i] ?? ""} onChange={(e) => setLots(setSerial(lots, l.key, i, e.target.value))} />
                                ))}
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label className="text-xs">Fine troy ounces</Label>
                                <Input className={l.fineOz ? undefined : "border-amber-500"} inputMode="decimal" value={l.fineOz ?? ""} onChange={(e) => setLots(setLot(lots, l.key, { fineOz: e.target.value.replace(",", ".") }))} />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Cost ({found.currency})</Label>
                                <Input className={l.cost ? undefined : "border-amber-500"} inputMode="decimal" value={l.cost ?? ""} onChange={(e) => setLots(setLot(lots, l.key, { cost: e.target.value.replace(",", ".") }))} />
                            </div>
                        </div>
                    </div>
                            ))}
                    </section>
                ))}

        </ReviewLayout>
    )
}
