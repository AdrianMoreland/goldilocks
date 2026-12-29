import { useState } from "react"
import { Link } from "react-router-dom"
import { conversionRate, managementFiguresCsv, type AnalyticsKpi, type ManagementFigure } from "@goldilocks/shared-types"
import { ArrowLeft, Download } from "lucide-react"
import { useManagementFigures } from "@/api/management-figures.api"
import { BaseLayout } from "@/components/layouts/base-layout"
import { pageName } from "@/config/page-names"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { downloadTextFile } from "@/lib/download"
import { ChartCard, Empty, KpiRow, TabSkeleton } from "../components/kit"
import { fmt } from "../format"
import { TabError } from "../tabs/tab-error"

const monthName = (month: string) => new Intl.DateTimeFormat("en-IE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))

/** This month and the 23 before it, newest first, counted in Dublin time like the figures themselves. */
function recentMonths(): string[] {
    const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date()).split("-").map(Number)
    return Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7))
}

const percent = (n: number | null) => (n === null ? "–" : fmt.pct(n))

function FigureTable({ name, rows }: { name: string; rows: ManagementFigure[] }) {
    if (rows.length === 0) return <Empty>Nothing recorded in this month.</Empty>
    return (
        <div className="max-h-[32rem] overflow-auto">
            <Table className="text-xs tabular-nums">
                <TableHeader>
                    <TableRow>
                        <TableHead>{name}</TableHead>
                        {["Paid trades", "Pieces", "Sales", "Profit", "Margin", "Quotes", "Converted", "Conversion"].map((h) => (
                            <TableHead key={h} className="text-right">{h}</TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((r) => (
                        <TableRow key={r.label}>
                            <TableCell className="min-w-28 font-medium whitespace-normal">{r.label}</TableCell>
                            <TableCell className="text-right">{fmt.count(r.trades)}</TableCell>
                            <TableCell className="text-right">{fmt.count(r.pieces)}</TableCell>
                            <TableCell className="text-right">{fmt.eur(r.sales)}</TableCell>
                            <TableCell className="text-right">{fmt.eur(r.profit)}</TableCell>
                            <TableCell className="text-right">{percent(r.margin)}</TableCell>
                            <TableCell className="text-right">{fmt.count(r.quotes)}</TableCell>
                            <TableCell className="text-right">{fmt.count(r.converted)}</TableCell>
                            <TableCell className="text-right">{percent(conversionRate(r))}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

function totals(t: ManagementFigure): AnalyticsKpi[] {
    const tile = (key: string, label: string, unit: AnalyticsKpi["unit"], value: number | null, hint?: string): AnalyticsKpi => ({ key, label, unit, value, previous: null, hint })
    return [
        tile("sales", "Sales", "eur", t.sales, `${fmt.count(t.trades)} paid trades, ${fmt.count(t.pieces)} pieces`),
        tile("profit", "Profit", "eur", t.profit, "as recorded on the tradesheet"),
        tile("margin", "Margin", "pct", t.margin, "profit ÷ receipts"),
        tile("conversion", "Conversion", "pct", conversionRate(t), `${fmt.count(t.converted)} of ${fmt.count(t.quotes)} quotes${t.open ? `, ${fmt.count(t.open)} still open` : ""}`),
    ]
}

/** Management figures (admin): one month by branch, product and person, with a CSV of the same numbers. */
export default function ManagementFiguresPage() {
    const [months] = useState(recentMonths)
    const [month, setMonth] = useState(months[0])
    const q = useManagementFigures(month)
    return (
        <BaseLayout title="Management figures" description="Volume, margin and conversion by month">
            <div className="space-y-4 px-4 lg:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button asChild variant="ghost" size="sm" className="cursor-pointer">
                        <Link to="/analytics">
                            <ArrowLeft aria-hidden /> {pageName("Analytics")}
                        </Link>
                    </Button>
                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={month} onValueChange={setMonth}>
                            <SelectTrigger size="sm" className="h-8 min-w-40 text-xs" aria-label="Month">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent align="end">
                                {months.map((m) => (
                                    <SelectItem key={m} value={m}>{monthName(m)}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            size="sm"
                            variant="outline"
                            className="cursor-pointer"
                            disabled={!q.data}
                            onClick={() => q.data && downloadTextFile(`goldilocks-figures-${q.data.month}.csv`, managementFiguresCsv(q.data))}
                        >
                            <Download aria-hidden /> Export CSV
                        </Button>
                    </div>
                </div>
                {q.isPending ? (
                    <TabSkeleton />
                ) : q.isError ? (
                    <TabError onRetry={() => void q.refetch()} />
                ) : (
                    <>
                        <KpiRow kpis={totals(q.data.total)} />
                        <ChartCard title="By branch">
                            <FigureTable name="Branch" rows={q.data.byBranch} />
                        </ChartCard>
                        <ChartCard title="By product">
                            <FigureTable name="Product" rows={q.data.byProduct} />
                        </ChartCard>
                        <ChartCard title="By person" description="The initials on the tradesheet. A quote counts for whoever first quoted it.">
                            <FigureTable name="Initials" rows={q.data.byPerson} />
                        </ChartCard>
                        <p className="text-muted-foreground text-xs">
                            Figures come from the imported tradesheet. Margin leaves out sales with no profit recorded. A quote converts when a payment follows within 7 days; re-quotes to one customer count once, and a sale with no earlier quote counts as converted the same day.
                        </p>
                    </>
                )}
            </div>
        </BaseLayout>
    )
}
