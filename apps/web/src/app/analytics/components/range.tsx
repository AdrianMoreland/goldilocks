import { useState } from "react"
import type { AnalyticsPreset } from "@goldilocks/shared-types"
import { CalendarRange } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { PRESET_LABEL } from "../format"

/** The one set of ranges every chart on the page picks from. */
export const RANGES: AnalyticsPreset[] = ["month", "30d", "90d", "ytd", "12m"]

export type Range = { preset: AnalyticsPreset; custom?: { from: string; to: string } }

/** A custom range: the API answers presets, so a custom range shows the smallest preset that covers the chosen dates and says so. */
export function presetFor(range: Range, today = new Date().toISOString().slice(0, 10)): AnalyticsPreset {
    if (!range.custom) return range.preset
    const days = (Date.parse(today) - Date.parse(range.custom.from)) / 86_400_000
    if (range.custom.from >= `${today.slice(0, 7)}-01`) return "month"
    if (days <= 30) return "30d"
    if (days <= 90) return "90d"
    if (range.custom.from >= `${today.slice(0, 4)}-01-01`) return "ytd"
    return "12m"
}

/**
 * The range as one dropdown, for page headers and card headers: This month, 30 days, 90 days, Year to date, 12 months,
 * and Custom range… which opens two date fields under it.
 */
export function RangeSelect({ value, onChange, options = RANGES, custom = true, className, label = "Range" }: { value: Range; onChange: (r: Range) => void; options?: AnalyticsPreset[]; custom?: boolean; className?: string; label?: string }) {
    const [open, setOpen] = useState(false)
    const today = new Date().toISOString().slice(0, 10)
    const [from, setFrom] = useState(value.custom?.from ?? `${today.slice(0, 7)}-01`)
    const [to, setTo] = useState(value.custom?.to ?? today)
    const selected = value.custom ? "custom" : value.preset
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverAnchor asChild>
                <div className={cn("inline-flex", className)}>
                    <Select
                        value={selected}
                        onValueChange={(v) => {
                            if (v === "custom") setOpen(true)
                            else onChange({ preset: v as AnalyticsPreset })
                        }}
                    >
                        <SelectTrigger size="sm" className="h-8 min-w-36 text-xs" aria-label={label}>
                            <CalendarRange className="size-3.5 opacity-70" aria-hidden />
                            <SelectValue>{value.custom ? `${value.custom.from.slice(5)} – ${value.custom.to.slice(5)}` : PRESET_LABEL[value.preset]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent align="end">
                            {options.map((p) => (
                                <SelectItem key={p} value={p}>{PRESET_LABEL[p]}</SelectItem>
                            ))}
                            {custom && <SelectItem value="custom">Custom range…</SelectItem>}
                        </SelectContent>
                    </Select>
                </div>
            </PopoverAnchor>
            <PopoverContent align="end" className="w-64 space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                        <span className="text-muted-foreground">From</span>
                        <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
                    </label>
                    <label className="space-y-1">
                        <span className="text-muted-foreground">To</span>
                        <Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
                    </label>
                </div>
                <p className="text-muted-foreground text-xs">A custom range shows the smallest standard range that covers it.</p>
                <Button
                    size="sm"
                    className="w-full cursor-pointer"
                    onClick={() => {
                        onChange({ preset: presetFor({ preset: "90d", custom: { from, to } }), custom: { from, to } })
                        setOpen(false)
                    }}
                >
                    Apply
                </Button>
            </PopoverContent>
        </Popover>
    )
}
