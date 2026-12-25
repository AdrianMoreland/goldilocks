import { useState, type FormEvent } from "react"
import { Trash2 } from "lucide-react"
import { PRICE_ALERT_MAX_PER_PERSON, type AnalyticsMetal, type PriceAlertDirection } from "@goldilocks/shared-types"
import { usePriceAlerts } from "@/api/price-alerts.api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { dayLabel, titleCase } from "../format"
import { parsePrice } from "../price-input"
import { ChartCard } from "./kit"

const METALS: AnalyticsMetal[] = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]
const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })

/** My own thresholds on spot prices: the header bell tells me when a newly stored price crosses one. */
export function PriceAlerts() {
    const { list, add, remove } = usePriceAlerts()
    const [metal, setMetal] = useState<AnalyticsMetal>("GOLD")
    const [direction, setDirection] = useState<PriceAlertDirection>("above")
    const [price, setPrice] = useState("")
    const value = parsePrice(price)
    const full = (list.data?.length ?? 0) >= PRICE_ALERT_MAX_PER_PERSON

    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (value === null || full) return
        add.mutate({ metalType: metal, direction, priceEur: value }, { onSuccess: () => setPrice("") })
    }

    return (
        <ChartCard title="My price alerts" description="The bell at the top tells you when a newly stored spot price crosses your level (€ per ounce)">
            <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
                <Select value={metal} onValueChange={(v) => setMetal(v as AnalyticsMetal)}>
                    <SelectTrigger size="sm" className="h-9 w-32" aria-label="Metal">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {METALS.map((m) => (
                            <SelectItem key={m} value={m}>{titleCase(m)}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={direction} onValueChange={(v) => setDirection(v as PriceAlertDirection)}>
                    <SelectTrigger size="sm" className="h-9 w-40" aria-label="Direction">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="above">At or above</SelectItem>
                        <SelectItem value="below">At or below</SelectItem>
                    </SelectContent>
                </Select>
                <Input className="h-9 w-32" inputMode="decimal" placeholder="€ per oz" aria-label="Price in euro per ounce" value={price} onChange={(e) => setPrice(e.target.value)} />
                <Button type="submit" size="sm" className="h-9" disabled={value === null || full || add.isPending}>
                    Add alert
                </Button>
            </form>
            {price.trim() !== "" && (
                <p className="text-muted-foreground mt-2 text-xs" role="status">
                    {value === null ? "Type a price like 3500 or 3,500.50, with a point for cents." : `Will be saved as ${euro.format(value)}.`}
                </p>
            )}
            {full && <p className="text-muted-foreground mt-2 text-xs">You have {PRICE_ALERT_MAX_PER_PERSON} alerts, the most allowed. Remove one to add another.</p>}
            {list.isError ? (
                <p className="text-muted-foreground mt-3 text-sm">Your alerts couldn&apos;t be loaded.</p>
            ) : list.data?.length === 0 ? (
                <p className="text-muted-foreground mt-3 text-sm">No alerts yet.</p>
            ) : (
                <ul className="mt-3 divide-y text-sm">
                    {(list.data ?? []).map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2 py-1">
                            <span className="min-w-0">
                                {titleCase(a.metalType)} at or {a.direction} <span className="font-medium tabular-nums">{euro.format(a.priceEur)}</span>
                                {a.lastNotifiedAt && <span className="text-muted-foreground text-xs"> · last told {dayLabel(a.lastNotifiedAt.slice(0, 10))}</span>}
                            </span>
                            <Button type="button" variant="ghost" size="icon" aria-label={`Remove the ${titleCase(a.metalType)} alert at ${euro.format(a.priceEur)}`} disabled={remove.isPending} onClick={() => remove.mutate(a.id)}>
                                <Trash2 />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </ChartCard>
    )
}
