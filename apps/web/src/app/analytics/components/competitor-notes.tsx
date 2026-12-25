import { useState, type FormEvent } from "react"
import { Trash2 } from "lucide-react"
import { useCompetitorNotes } from "@/api/competitor-notes.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { parsePrice } from "../price-input"
import { TabError } from "../tabs/tab-error"
import { ChartCard, Empty, TabSkeleton } from "./kit"

const money = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fullDay = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const dayText = (iso: string) => fullDay.format(new Date(`${iso}T00:00:00Z`))
const localToday = () => {
    const d = new Date()
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

/** What competitors were asking, noted by hand. Reference only: no price is worked out from it. */
export function CompetitorNotes() {
    const { list, add, remove } = useCompetitorNotes()
    const [competitor, setCompetitor] = useState("")
    const [product, setProduct] = useState("")
    const [price, setPrice] = useState("")
    const [checkedOn, setCheckedOn] = useState(localToday)
    const [search, setSearch] = useState("")
    const value = parsePrice(price)
    const ready = competitor.trim() !== "" && product.trim() !== "" && value !== null && checkedOn !== "" && checkedOn <= localToday()

    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (!ready || value === null || add.isPending) return
        // Competitor and date stay, to note several products from one visit.
        add.mutate({ competitor: competitor.trim(), product: product.trim(), priceEur: value, checkedOn }, { onSuccess: () => { setProduct(""); setPrice("") } })
    }

    const notes = list.data ?? []
    const words = search.trim().toLowerCase()
    const rows = notes.filter((n) => `${n.competitor} ${n.product}`.toLowerCase().includes(words))

    return (
        <ChartCard title="Competitor price notes" description="Typed in by hand, for reference only. Nothing here changes any price.">
            <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
                <Input className="h-9 w-full sm:w-44" placeholder="Competitor" aria-label="Competitor" maxLength={80} list="competitor-names" value={competitor} onChange={(e) => setCompetitor(e.target.value)} />
                <datalist id="competitor-names">
                    {[...new Set(notes.map((n) => n.competitor))].map((c) => <option key={c} value={c} />)}
                </datalist>
                <Input className="h-9 w-full sm:w-56" placeholder="Product" aria-label="Product" maxLength={120} list="competitor-products" value={product} onChange={(e) => setProduct(e.target.value)} />
                <datalist id="competitor-products">
                    {[...new Set(notes.map((n) => n.product))].map((p) => <option key={p} value={p} />)}
                </datalist>
                <Input className="h-9 w-32" inputMode="decimal" placeholder="Price €" aria-label="Price in euro" value={price} onChange={(e) => setPrice(e.target.value)} />
                <Input className="h-9 w-44" type="date" aria-label="Date checked" max={localToday()} value={checkedOn} onChange={(e) => setCheckedOn(e.target.value)} />
                <Button type="submit" size="sm" className="h-9" disabled={!ready || add.isPending}>
                    Add note
                </Button>
            </form>
            {price.trim() !== "" && (
                <p className="text-muted-foreground text-xs" role="status">
                    {value === null ? "Type a price like 3500 or 3,500.50, with a point for cents." : `Will be saved as ${money.format(value)}.`}
                </p>
            )}
            {list.isPending ? (
                <TabSkeleton />
            ) : list.isError ? (
                <TabError onRetry={() => void list.refetch()} />
            ) : notes.length === 0 ? (
                <Empty>No competitor prices noted yet.</Empty>
            ) : (
                <>
                    <Input type="search" className="h-8 w-full text-xs sm:w-56" aria-label="Find a note" placeholder="Find a note" value={search} onChange={(e) => setSearch(e.target.value)} />
                    {rows.length === 0 ? (
                        <Empty>No note matches.</Empty>
                    ) : (
                        <div className="max-h-96 overflow-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Product</TableHead>
                                        <TableHead className="text-right">Price</TableHead>
                                        <TableHead>Date checked</TableHead>
                                        <TableHead><span className="sr-only">Remove</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((n) => (
                                        <TableRow key={n.id}>
                                            <TableCell className="whitespace-normal">
                                                {n.product}
                                                <span className="text-muted-foreground block text-xs">{n.competitor}{n.addedBy ? ` · noted by ${n.addedBy}` : ""}</span>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">{money.format(n.priceEur)}</TableCell>
                                            <TableCell className="whitespace-normal">{dayText(n.checkedOn)}</TableCell>
                                            <TableCell className="text-right">
                                                {n.canRemove && (
                                                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove the ${n.competitor} note for ${n.product}`} disabled={remove.isPending} onClick={() => remove.mutate(n.id)}>
                                                        <Trash2 />
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </>
            )}
        </ChartCard>
    )
}
