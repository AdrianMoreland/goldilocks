import { useState, type ReactNode } from "react"
import { Bar, BarChart, CartesianGrid, Cell, Line, ComposedChart, ReferenceLine, XAxis, YAxis } from "recharts"
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { dayLabel } from "../format"

/** Hover tooltip for the hand-drawn charts: follows the pointer inside the chart box. */
function useTip() {
    const [tip, setTip] = useState<{ x: number; y: number; text: ReactNode } | null>(null)
    const show = (e: React.MouseEvent, text: ReactNode) => {
        const box = (e.currentTarget as SVGElement).ownerSVGElement?.getBoundingClientRect()
        if (!box) return
        setTip({ x: e.clientX - box.left, y: e.clientY - box.top, text })
    }
    const node = tip && (
        <div role="tooltip" className="bg-background pointer-events-none absolute z-10 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm" style={{ left: tip.x + 12, top: tip.y + 12 }}>
            {tip.text}
        </div>
    )
    return { show, hide: () => setTip(null), node }
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const RISE = "var(--status-ok)"
const FALL = "var(--status-bad)"

/**
 * Daily spot move, as in v10: one square per day, weeks across, Monday at the top. Rise and fall in the same green and
 * red as the metal cards' change; darker = bigger, on a fixed scale that tops out at a 2.5% move (in €/oz: 2.5% of the
 * latest close), so a colour means the same move whatever the range. Under 0.1% is flat grey. Today's live move is
 * added until the day closes. A summary line counts the days up and down and names the biggest move.
 */
export function MoveCalendar({ moves, from, to, unit, live }: { moves: { day: string; pct: number; eur: number; close: number }[]; from: string; to: string; unit: "pct" | "eur"; live?: { day: string; pct: number; eur: number; close: number } | null }) {
    const tip = useTip()
    const all = live && !moves.some((m) => m.day === live.day) ? [...moves, { ...live }] : moves
    const liveDay = live && !moves.some((m) => m.day === live.day) ? live.day : null
    const byDay = new Map(all.map((m) => [m.day, m]))
    const lastClose = all.at(-1)?.close ?? 1
    const STEP = 0.025
    const FLAT = 0.001
    const size = (m: { pct: number; eur: number }) => (unit === "pct" ? Math.abs(m.pct) / STEP : Math.abs(m.eur) / (lastClose * STEP))
    const start = new Date(`${from}T00:00:00Z`)
    const end = new Date(`${to}T00:00:00Z`)
    const offset = (start.getUTCDay() + 6) % 7
    const cells: { day: string; col: number; row: number }[] = []
    for (let d = new Date(start), i = 0; d <= end; d.setUTCDate(d.getUTCDate() + 1), i++) {
        cells.push({ day: d.toISOString().slice(0, 10), col: Math.floor((i + offset) / 7), row: (i + offset) % 7 })
    }
    const cols = (cells.at(-1)?.col ?? 0) + 1
    const S = 15
    const top = 16
    const monthMarks = cells.filter((c) => c.day.endsWith("-01") || c === cells[0])
    const FLAT_FILL = "color-mix(in oklab, var(--foreground) 16%, var(--card))"
    const shade = (sign: number, share: number) => `color-mix(in oklab, ${sign > 0 ? RISE : FALL} ${Math.round(20 + Math.min(1, share) * 75)}%, var(--card))`
    const fill = (day: string) => {
        const m = byDay.get(day)
        if (!m) return "transparent"
        if (Math.abs(m.pct) < FLAT) return FLAT_FILL
        return shade(m.pct, size(m))
    }
    const fmtMove = (m: { pct: number; eur: number }) =>
        `${m.pct >= 0 ? "+" : "−"}${Math.abs(m.pct * 100).toFixed(2)}% · ${m.eur >= 0 ? "+" : "−"}€${Math.abs(m.eur).toFixed(Math.abs(m.eur) < 10 ? 2 : 0)}/oz`
    const inRange = all.filter((m) => m.day >= from && m.day <= to)
    const ups = inRange.filter((m) => m.pct > FLAT).length
    const downs = inRange.filter((m) => m.pct < -FLAT).length
    const big = inRange.reduce<(typeof inRange)[number] | null>((a, m) => (!a || Math.abs(m.pct) > Math.abs(a.pct) ? m : a), null)
    const stepLabel = unit === "pct" ? "2.5%" : `€${(lastClose * STEP).toFixed(lastClose * STEP < 10 ? 2 : 0)}`
    const legend = (
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {[
                [shade(-1, 1), `Fall ${stepLabel}+`],
                [shade(-1, 0.35), "Small fall"],
                [FLAT_FILL, "Flat"],
                [shade(1, 0.35), "Small rise"],
                [shade(1, 1), `Rise ${stepLabel}+`],
            ].map(([c, l]) => (
                <span key={l} className="flex items-center gap-1">
                    <span className="inline-block size-3 rounded-sm" style={{ background: c }} /> {l}
                </span>
            ))}
            {liveDay && (
                <span className="flex items-center gap-1">
                    <span className="inline-block size-3 rounded-sm border border-dashed border-current" /> Today, live
                </span>
            )}
        </div>
    )
    const summary = big && (
        <p className="text-muted-foreground text-xs">
            {ups} days up, {downs} down. Biggest move: {big.pct >= 0 ? "+" : "−"}{Math.abs(big.pct * 100).toFixed(2)}% on {dayLabel(big.day)}.
        </p>
    )
    // One month: a wall calendar, Monday to Sunday across, big enough to read each day's move in its square.
    if (from.slice(0, 7) === to.slice(0, 7)) {
        return (
            <div className="space-y-2">
                <div className="grid grid-cols-7 gap-1.5 text-xs">
                    {WEEKDAYS.map((w) => (
                        <div key={w} className="text-muted-foreground px-1">{w}</div>
                    ))}
                    {Array.from({ length: offset }, (_, i) => <div key={`pad${i}`} />)}
                    {cells.map((c) => {
                        const m = byDay.get(c.day)
                        const isLive = c.day === liveDay
                        const strong = m ? Math.abs(m.pct) >= FLAT && size(m) > 0.55 : false
                        return (
                            <div
                                key={c.day}
                                className={"flex h-14 min-w-0 flex-col justify-between rounded-md p-1.5 sm:h-16" + (isLive ? " border border-dashed border-current" : m ? "" : " border border-dashed")}
                                style={{ background: fill(c.day), color: strong ? "oklch(0.16 0 0)" : undefined }}
                                title={m ? `${dayLabel(c.day)}${isLive ? " (live)" : ""}: ${fmtMove(m)}` : `${dayLabel(c.day)}: no close`}
                            >
                                <span className={strong ? "font-medium" : "text-muted-foreground"}>{Number(c.day.slice(8))}</span>
                                {m && (
                                    <span className="truncate font-semibold tabular-nums">
                                        {unit === "pct" ? `${m.pct >= 0 ? "+" : "−"}${Math.abs(m.pct * 100).toFixed(2)}%` : `${m.eur >= 0 ? "+" : "−"}€${Math.abs(m.eur).toFixed(Math.abs(m.eur) < 10 ? 2 : 0)}`}
                                    </span>
                                )}
                            </div>
                        )
                    })}
                </div>
                {legend}
                {summary}
            </div>
        )
    }
    return (
        <div className="space-y-2">
            <div className="relative overflow-x-auto">
                <svg viewBox={`0 0 ${cols * S + 34} ${7 * S + top}`} style={{ width: "100%", minWidth: cols * S + 34, maxWidth: (cols * S + 34) * 1.6 }} className="h-auto" role="img" aria-label="Daily spot moves" onMouseLeave={tip.hide}>
                    {monthMarks.map((c) => (
                        <text key={c.day} x={34 + c.col * S} y={11} className="fill-muted-foreground text-[10px]">
                            {MONTHS[Number(c.day.slice(5, 7)) - 1]}
                        </text>
                    ))}
                    {[0, 2, 4, 6].map((r) => (
                        <text key={r} x={0} y={top + r * S + 11} className="fill-muted-foreground text-xs">{WEEKDAYS[r]}</text>
                    ))}
                    {cells.map((c) => {
                        const m = byDay.get(c.day)
                        const isLive = c.day === liveDay
                        return (
                            <rect
                                key={c.day}
                                x={34 + c.col * S}
                                y={top + c.row * S}
                                width={S - 2}
                                height={S - 2}
                                rx={3}
                                fill={fill(c.day)}
                                stroke={isLive ? "var(--foreground)" : m ? "none" : "color-mix(in oklab, var(--foreground) 10%, transparent)"}
                                strokeWidth={isLive ? 1.5 : m ? 0 : 1}
                                strokeDasharray={isLive ? "2 1.5" : undefined}
                                onMouseMove={(e) =>
                                    tip.show(e, m ? <><b>{dayLabel(c.day)}{isLive ? " (live)" : ""}</b> · {fmtMove(m)} · {isLive ? "now" : "close"} €{m.close.toFixed(m.close < 100 ? 2 : 0)}</> : <><b>{dayLabel(c.day)}</b> · no close (market shut)</>)
                                }
                            />
                        )
                    })}
                </svg>
                {tip.node}
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {[
                    [shade(-1, 1), `Fall ${stepLabel}+`],
                    [shade(-1, 0.35), "Small fall"],
                    [FLAT_FILL, "Flat"],
                    [shade(1, 0.35), "Small rise"],
                    [shade(1, 1), `Rise ${stepLabel}+`],
                ].map(([c, l]) => (
                    <span key={l} className="flex items-center gap-1">
                        <span className="inline-block size-3 rounded-sm" style={{ background: c }} /> {l}
                    </span>
                ))}
                {liveDay && (
                    <span className="flex items-center gap-1">
                        <span className="inline-block size-3 rounded-sm border border-dashed border-current" /> Today, live
                    </span>
                )}
            </div>
            {big && (
                <p className="text-muted-foreground text-xs">
                    {ups} days up, {downs} down. Biggest move: {big.pct >= 0 ? "+" : "−"}{Math.abs(big.pct * 100).toFixed(2)}% on {dayLabel(big.day)}.
                </p>
            )}
        </div>
    )
}

export interface SankeyNode {
    id: string
    label: string
    column: number
    color: string
}
export interface SankeyLink {
    from: string
    to: string
    value: number
}

/**
 * A left-to-right flow of money. Node height = money through it, on one scale for the whole chart; bands keep the
 * colour of the node they leave. Columns scroll sideways on a phone rather than squeezing labels together.
 */
export function Sankey({ nodes, links, format, height = 300, minWidth = 560 }: { nodes: SankeyNode[]; links: SankeyLink[]; format: (n: number) => string; height?: number; minWidth?: number }) {
    const tip = useTip()
    const W = Math.max(minWidth, 960)
    const cols = Math.max(...nodes.map((n) => n.column)) + 1
    const NODE_W = 12
    const GAP = 12
    const LABEL = 150
    const LEFT = 128
    const through = (id: string) => Math.max(links.filter((l) => l.to === id).reduce((a, l) => a + l.value, 0), links.filter((l) => l.from === id).reduce((a, l) => a + l.value, 0))
    const colTotals = Array.from({ length: cols }, (_, c) => nodes.filter((n) => n.column === c).reduce((a, n) => a + through(n.id), 0))
    const colCounts = Array.from({ length: cols }, (_, c) => nodes.filter((n) => n.column === c).length)
    const scale = Math.min(...colTotals.map((t, c) => (height - GAP * (colCounts[c] - 1)) / Math.max(t, 1)))
    const x = (c: number) => LEFT + (c * (W - LEFT - LABEL - NODE_W)) / Math.max(1, cols - 1)
    const pos = new Map<string, { x: number; y: number; h: number; outY: number; inY: number }>()
    for (let c = 0; c < cols; c++) {
        // Later columns start level with the node that feeds them, so a split sits beside its source.
        const feeders = links.filter((l) => nodes.find((n) => n.id === l.to)?.column === c).map((l) => pos.get(l.from)).filter(Boolean) as { y: number }[]
        let y = c >= 2 && feeders.length ? Math.min(...feeders.map((f) => f.y)) : 0
        const colHeight = nodes.filter((n) => n.column === c).reduce((a, n) => a + Math.max(2, through(n.id) * scale) + GAP, -GAP)
        y = Math.min(y, Math.max(0, height - colHeight))
        for (const n of nodes.filter((n) => n.column === c)) {
            const h = Math.max(2, through(n.id) * scale)
            pos.set(n.id, { x: x(c), y, h, outY: y, inY: y })
            y += h + GAP
        }
    }
    const paths = links
        .filter((l) => l.value > 0)
        .map((l) => {
            const a = pos.get(l.from)!
            const b = pos.get(l.to)!
            const h = Math.max(1.5, l.value * scale)
            const y1 = a.outY + h / 2
            const y2 = b.inY + h / 2
            a.outY += h
            b.inY += h
            const x1 = a.x + NODE_W
            const x2 = b.x
            const mid = (x1 + x2) / 2
            return { l, h, d: `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`, color: nodes.find((n) => n.id === l.from)?.color ?? "var(--muted-foreground)" }
        })
    const label = (id: string) => nodes.find((n) => n.id === id)?.label ?? id
    return (
        <div className="relative overflow-x-auto">
            <svg viewBox={`-2 -6 ${W + 4} ${height + 12}`} width={W} height={height + 12} className="max-w-none sm:w-full" role="img" aria-label="Where the money goes" onMouseLeave={tip.hide}>
                {paths.map((p) => (
                    <path
                        key={`${p.l.from}>${p.l.to}`}
                        d={p.d}
                        fill="none"
                        stroke={`color-mix(in oklab, ${p.color} 45%, var(--card))`}
                        strokeWidth={p.h}
                        strokeOpacity={0.85}
                        onMouseMove={(e) => tip.show(e, <><b>{label(p.l.from)} → {label(p.l.to)}</b> · {format(p.l.value)}</>)}
                    />
                ))}
                {nodes.map((n) => {
                    const p = pos.get(n.id)!
                    const lastCol = n.column === cols - 1
                    return (
                        <g key={n.id} onMouseMove={(e) => tip.show(e, <><b>{n.label}</b> · {format(through(n.id))}</>)}>
                            <rect x={p.x} y={p.y} width={NODE_W} height={p.h} rx={3} fill={n.color} />
                            <text
                                x={n.column === 0 ? p.x - 6 : p.x + NODE_W + 6}
                                y={p.y + p.h / 2}
                                dominantBaseline="middle"
                                textAnchor={n.column === 0 ? "end" : "start"}
                                className="fill-foreground text-xs"
                                style={lastCol || n.column === 0 ? undefined : { paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 4, strokeLinejoin: "round" }}
                            >
                                <tspan className="font-medium">{n.label}</tspan>
                                <tspan className="fill-muted-foreground"> {format(through(n.id))}</tspan>
                            </text>
                        </g>
                    )
                })}
            </svg>
            {tip.node}
        </div>
    )
}

const GRID = <CartesianGrid vertical={false} strokeDasharray="0" className="stroke-border/60" />

/** Pieces in above the line and out below it, with the day's net as a line: the net is readable at a glance. */
export function DivergingBars({ data, format }: { data: { day: string; in: number; out: number }[]; format: (n: number) => string }) {
    const rows = data.map((d) => ({ day: d.day, in: d.in, out: -d.out, net: d.in - d.out }))
    const config: ChartConfig = {
        in: { label: "In", color: "var(--sequential)" },
        out: { label: "Out", color: "color-mix(in oklab, var(--foreground) 45%, var(--card))" },
        net: { label: "Net", color: "var(--foreground)" },
    }
    return (
        <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <ComposedChart data={rows} stackOffset="sign" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                {GRID}
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickFormatter={dayLabel} minTickGap={24} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} width={40} fontSize={12} tickFormatter={(v) => format(Math.abs(v))} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => dayLabel(String(v))} formatter={(v, n) => [`${format(Math.abs(Number(v)))}`, ` ${config[String(n)]?.label ?? n}`]} />} />
                <Bar dataKey="in" stackId="m" fill="var(--color-in)" radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="out" stackId="m" fill="var(--color-out)" radius={[0, 0, 3, 3]} maxBarSize={18} />
                <Line dataKey="net" type="monotone" stroke="var(--color-net)" strokeWidth={2} dot={{ r: 2.5 }} />
                <ChartLegend content={<ChartLegendContent />} />
            </ComposedChart>
        </ChartContainer>
    )
}

/** Shares of a whole per month: each column adds to 100%. */
export function ShareColumns({ data, keys, labels, colors }: { data: { month: string; [k: string]: number | string }[]; keys: string[]; labels: Record<string, string>; colors: Record<string, string> }) {
    const config: ChartConfig = Object.fromEntries(keys.map((k) => [k, { label: labels[k] ?? k, color: colors[k] }]))
    const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`
    return (
        <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <BarChart data={data} stackOffset="expand" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                {GRID}
                <XAxis dataKey="month" tickLine={false} axisLine={false} tickFormatter={monthLabel} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} width={40} fontSize={12} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => monthLabel(String(v))} />} />
                {keys.map((k, i) => (
                    <Bar key={k} dataKey={k} stackId="s" fill={`var(--color-${k})`} stroke="var(--card)" strokeWidth={1} radius={i === keys.length - 1 ? [3, 3, 0, 0] : 0} maxBarSize={36} />
                ))}
                <ChartLegend content={<ChartLegendContent />} />
            </BarChart>
        </ChartContainer>
    )
}

/** Ranked bars where each bar keeps its category's colour (the same colour as in the donut view). */
export function ColorBars({ data, format }: { data: { label: string; value: number; color: string }[]; format: (n: number) => string }) {
    const sorted = [...data].sort((a, b) => b.value - a.value)
    const max = Math.max(1, ...sorted.map((d) => d.value))
    return (
        <ul className="space-y-2" role="list">
            {sorted.map((d) => (
                <li key={d.label} className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-3 text-sm">
                    <span className="text-muted-foreground truncate text-right text-xs">{d.label}</span>
                    <span className="flex items-center gap-2">
                        <span className="h-4 rounded-r-[4px]" style={{ width: `${(d.value / max) * 85}%`, background: d.color, minWidth: 2 }} title={`${d.label}: ${format(d.value)}`} />
                        <span className="text-xs tabular-nums">{format(d.value)}</span>
                    </span>
                </li>
            ))}
        </ul>
    )
}

/** One column per category, each in its category's colour: for short ranges, where a stack per month would be one or two bars. */
export function ColorColumns({ data, format }: { data: { label: string; value: number; color: string }[]; format: (n: number) => string }) {
    const config: ChartConfig = { value: { label: "Trades", color: "var(--chart-1)" } }
    const rows = [...data].sort((a, b) => b.value - a.value)
    return (
        <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <BarChart data={rows} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
                {GRID}
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} width={40} fontSize={12} tickFormatter={(v) => format(Number(v))} />
                <ChartTooltip content={<ChartTooltipContent hideIndicator formatter={(v) => format(Number(v))} />} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56} label={{ position: "top", fontSize: 11, className: "fill-foreground", formatter: (v: unknown) => format(Number(v)) }}>
                    {rows.map((r) => (
                        <Cell key={r.label} fill={r.color} />
                    ))}
                </Bar>
            </BarChart>
        </ChartContainer>
    )
}
