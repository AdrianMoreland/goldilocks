import { useState } from "react"
import { usePriceOnDate, useProductPriceHistory } from "@/api/price-history.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { titleCase } from "../format"
import { TabError } from "../tabs/tab-error"
import { TimeLine } from "./charts"
import { BLUE, SINGLE } from "./colors"
import { ChartCard, Empty, TabSkeleton } from "./kit"

// Always to the cent: these are the recorded figures, so nothing is shortened.
const money = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fullDay = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const dayText = (iso: string) => fullDay.format(new Date(`${iso}T00:00:00Z`))

/** What the Price and Buyback were on a date, and one product's record over time. Read-only. */
export function PriceLookup() {
    const [date, setDate] = useState("")
    const [search, setSearch] = useState("")
    const [productId, setProductId] = useState<number | null>(null)
    return (
        <ChartCard title="Price lookup" description="The Price and Buyback recorded once a day, around 17:45 Dublin time. It is the list price, not what a customer paid: check the invoice for that.">
            {productId === null ? (
                <OnDate date={date} onDate={setDate} search={search} onSearch={setSearch} onPick={setProductId} />
            ) : (
                <OneProduct productId={productId} onBack={() => setProductId(null)} />
            )}
        </ChartCard>
    )
}

function OnDate({ date, onDate, search, onSearch, onPick }: { date: string; onDate: (d: string) => void; search: string; onSearch: (s: string) => void; onPick: (id: number) => void }) {
    const q = usePriceOnDate(date)
    if (q.isPending) return <TabSkeleton />
    if (q.isError) return <TabError onRetry={() => void q.refetch()} />
    const d = q.data
    if (!d.firstDay || !d.lastDay) return <Empty>No prices have been recorded yet.</Empty>
    const words = search.trim().toLowerCase()
    const rows = d.products.filter((p) => `${p.name} ${p.metalType}`.toLowerCase().includes(words))
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <Input type="date" aria-label="Date" className="h-8 w-40 text-xs" min={d.firstDay} value={date || (d.day ?? "")} onChange={(e) => onDate(e.target.value)} />
                <Input type="search" aria-label="Find a product" placeholder="Find a product" className="h-8 w-48 text-xs" value={search} onChange={(e) => onSearch(e.target.value)} />
            </div>
            <p className="text-muted-foreground text-xs" role="status">
                {!d.day
                    ? `No record on or before that date. The record starts on ${dayText(d.firstDay)}.`
                    : d.requested && d.requested !== d.day
                        ? `Nothing was recorded on ${dayText(d.requested)}. These are the figures of ${dayText(d.day)}, the closest earlier day.`
                        : `Figures of ${dayText(d.day)}. Pick a product to see its history.`}
            </p>
            {d.day && (rows.length === 0 ? (
                <Empty>No product matches.</Empty>
            ) : (
                <div className="max-h-96 overflow-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Product</TableHead>
                                <TableHead className="text-right">Price</TableHead>
                                <TableHead className="text-right">Buyback</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((p) => (
                                <TableRow key={p.productId}>
                                    <TableCell className="whitespace-normal">
                                        <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onPick(p.productId)}>{p.name}</button>
                                        <span className="text-muted-foreground block text-xs">{titleCase(p.metalType)}</span>
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">{money.format(p.priceEur)}</TableCell>
                                    <TableCell className="text-right tabular-nums">{money.format(p.buybackEur)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ))}
        </div>
    )
}

function OneProduct({ productId, onBack }: { productId: number; onBack: () => void }) {
    const q = useProductPriceHistory(productId)
    const back = <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onBack}>Back to all products</Button>
    if (q.isPending) return <TabSkeleton />
    if (q.isError) return <div className="space-y-3">{back}<TabError onRetry={() => void q.refetch()} /></div>
    const { name, points } = q.data
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {back}
                <h3 className="text-sm font-medium">{name}</h3>
            </div>
            {points.length === 0 ? (
                <Empty>No prices have been recorded for this product.</Empty>
            ) : (
                <>
                    <TimeLine
                        data={points}
                        xKey="day"
                        xFormat={dayText}
                        series={[{ key: "priceEur", label: "Price", color: SINGLE }, { key: "buybackEur", label: "Buyback", color: BLUE, dashed: true }]}
                        format={(n) => money.format(n)}
                        curve="linear"
                    />
                    <div className="max-h-72 overflow-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead className="text-right">Price</TableHead>
                                    <TableHead className="text-right">Buyback</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {[...points].reverse().map((p) => (
                                    <TableRow key={p.day}>
                                        <TableCell>{dayText(p.day)}</TableCell>
                                        <TableCell className="text-right tabular-nums">{money.format(p.priceEur)}</TableCell>
                                        <TableCell className="text-right tabular-nums">{money.format(p.buybackEur)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
        </div>
    )
}
