"use client"

import * as React from "react"
import {Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis} from "recharts"

import {useUserPreference} from "@/hooks/use-user-preference.hook"
import {
    Card,
    CardAction,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import {
    type ChartConfig,
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from "@/components/ui/chart"
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {ChevronDown} from "lucide-react"
import {Button} from "@/components/ui/button"
import {useQuery} from "@tanstack/react-query"
import {useMarketDataApi} from "@/api/market-data.api"
import {queryKeys} from "@/lib/query-keys"
import {useRedesign} from "@/replica/mode"


import type {HistoricSpot, MetalType,} from "@/lib/types"
import {METAL_ACCENT} from "./pricing-tools/tab-theme"

// Same metal colours as the spot cards (METAL_ACCENT) — a metal must read as
// one colour everywhere on the page, not violet on its card and rose here.
const chartConfig = {
    gold: {
        label: "Gold",
        color: METAL_ACCENT.GOLD,
    },
    silver: {
        label: "Silver",
        color: METAL_ACCENT.SILVER,
    },
    platinum: {
        label: "Platinum",
        color: METAL_ACCENT.PLATINUM,
    },
    palladium: {
        label: "Palladium",
        color: METAL_ACCENT.PALLADIUM,
    },
} satisfies ChartConfig;


type ChartMetalKey = | "gold" | "silver" | "platinum" | "palladium";


const chartMetalKeys: ChartMetalKey[] = [
    "gold",
    "silver",
    "platinum",
    "palladium",
];


type ChartRow = { date: string; } & Partial<Record<ChartMetalKey, number>>;
type ChartMode = | "all" | "selected";
type DisplayMode = | "absolute" | "performance";
type TimeRange = | "1d" | "7d" | "30d" | "90d" | "180d" | "365d" | "1825d";

interface ChartAreaInteractiveProps {
    data: HistoricSpot[];
    selectedMetal: MetalType | null;
    /** Hides the chart; the page leaves a one-line bar to bring it back. */
    onCollapse?: () => void;
}

export function ChartAreaInteractive({
                                         data,
                                         selectedMetal,
                                         onCollapse
                                     }: ChartAreaInteractiveProps) {
    // Defaults: 1Y range, just the selected metal (Gold on first launch —
    // see usePricingWorkbook's selectedMetal), absolute prices. Every change
    // is remembered per user. (A mobile-only "force 7D" effect used to live
    // here; it overwrote the remembered range on every narrow load.)
    const [timeRange, setTimeRange] = useUserPreference<TimeRange>("chart-range", "365d");
    const [chartMode, setChartMode] = useUserPreference<ChartMode>("chart-mode", "selected");
    const [displayMode, setDisplayMode] = useUserPreference<DisplayMode>("chart-display", "absolute");
    const redesign = useRedesign();
    const [showAverage, setShowAverage] = useUserPreference<boolean>("chart-average", false);
    const marketApi = useMarketDataApi();
    const intraday = useQuery({
        queryKey: queryKeys.intraday,
        queryFn: () => marketApi.getIntraday(),
        enabled: redesign,
        refetchInterval: 5 * 60_000,
    });

    // 1D: today since midnight (Dublin), offered only when today has enough points for the metal(s) on screen.
    const visibleMetals: ChartMetalKey[] = chartMode === "selected" && selectedMetal ? [selectedMetal.toLowerCase() as ChartMetalKey] : chartMetalKeys;
    const intradayRows = React.useMemo(() => {
        const grouped = new Map<string, ChartRow>();
        (intraday.data?.points ?? []).forEach((p) => {
            const key = p.timestamp;
            if (!grouped.has(key)) grouped.set(key, {date: key});
            grouped.get(key)![p.metalType.toLowerCase() as ChartMetalKey] = p.priceEur;
        });
        return Array.from(grouped.values()).sort((a, b) => a.date.localeCompare(b.date));
    }, [intraday.data]);
    const oneDayReady = redesign && visibleMetals.some((metal) =>
        intradayRows.filter((row) => typeof row[metal] === "number").length >= (intraday.data?.minPoints ?? 12));
    const effectiveRange: TimeRange = timeRange === "1d" && !oneDayReady ? "7d" : timeRange;

    const chartData = React.useMemo(() => {

        const grouped = new Map<string, ChartRow>();

        data.forEach((item) => {

            const date = item.timestamp.split("T")[0];

            if (!grouped.has(date)) {
                grouped.set(date, {date});
            }

            const row = grouped.get(date)!;

            const key = item.metalType.toLowerCase() as ChartMetalKey;

            row[key] = item.priceEur;
        });


        return Array.from(grouped.values())
            .sort((a, b) => a.date.localeCompare(b.date));


    }, [data]);

    const filteredData = React.useMemo(() => {

        let rows = effectiveRange === "1d" ? intradayRows : chartData.filter((item) => {

            const date = new Date(item.date);
            const start = new Date();

            const daysLookup: Record<TimeRange, number> = {
                "1d": 1,
                "7d": 7,
                "30d": 30,
                "90d": 90,
                "180d": 180,
                "365d": 365,
                "1825d": 1825,
            };

            const days = daysLookup[effectiveRange];

            start.setDate(start.getDate() - days);

            return date >= start;

        });


        if (displayMode === "performance") {

            const first = rows[0];


            rows = rows.map(row => {

                const result: ChartRow = {
                    date: row.date,
                };


                chartMetalKeys.forEach((metal) => {

                    const startValue = first[metal];
                    const currentValue = row[metal];


                    if (
                        startValue !== undefined &&
                        currentValue !== undefined
                    ) {
                        result[metal] =
                            ((currentValue / startValue) - 1) * 100;
                    }

                });


                return result;

            });

        }


        return rows;


    }, [
        chartData,
        intradayRows,
        effectiveRange,
        displayMode
    ]);

    // The optional period-average line: the mean of each visible metal over the range on screen.
    const averages = React.useMemo(() => {
        if (!redesign || !showAverage) return [];
        return visibleMetals.flatMap((metal) => {
            const values = filteredData.map((row) => row[metal]).filter((v): v is number => typeof v === "number" && isFinite(v));
            if (values.length === 0) return [];
            return [{metal, value: values.reduce((a, b) => a + b, 0) / values.length}];
        });
    }, [redesign, showAverage, visibleMetals.join(","), filteredData]);


    // Scale the Y axis to the range actually on screen (padded a little)
    // instead of recharts' default of always starting at 0 — a metal
    // hovering around €1,550 barely moves on a 0–1,550 axis.
    const yDomain = React.useMemo<[number, number]>(() => {
        const visibleKeys =
            chartMode === "selected" && selectedMetal
                ? [selectedMetal.toLowerCase() as ChartMetalKey]
                : chartMetalKeys;

        let min = Infinity;
        let max = -Infinity;

        filteredData.forEach((row) => {
            visibleKeys.forEach((key) => {
                const value = row[key];
                if (typeof value === "number" && isFinite(value)) {
                    if (value < min) min = value;
                    if (value > max) max = value;
                }
            });
        });

        if (!isFinite(min) || !isFinite(max)) return [0, 1];
        if (min === max) return [min - 1, max + 1];

        const padding = (max - min) * 0.1;
        return [min - padding, max + padding];
    }, [filteredData, chartMode, selectedMetal]);

    return (
        <Card className="@container/card flex h-full min-h-0 flex-col gap-2 py-3">
            <CardHeader className="px-4">
                <CardTitle className="flex items-center gap-1">
                    {onCollapse && (
                        <Button
                            size="icon"
                            variant="ghost"
                            className="-ml-2 size-7 cursor-pointer"
                            title="Hide the price chart (g)"
                            aria-label="Hide the price chart"
                            onClick={onCollapse}
                        >
                            <ChevronDown className="size-4"/>
                        </Button>
                    )}
                    Spot price history
                </CardTitle>
                <CardAction className="flex items-center gap-2">

                    {/* All Metals / Selected toggle */}
                    <Button
                        size="sm"
                        variant={chartMode === "selected" ? "default" : "secondary"}
                        disabled={!selectedMetal && chartMode === "all"}
                        onClick={() =>
                            setChartMode(chartMode === "all" ? "selected" : "all")
                        }
                    >
                        {chartMode === "all" ? "All Metals" : "Selected"}
                    </Button>


                    {/* Absolute / Performance toggle */}
                    <Button
                        size="sm"
                        variant={
                            displayMode === "absolute"
                                ? "default"
                                : "secondary"
                        }
                        onClick={() =>
                            setDisplayMode(
                                displayMode === "absolute"
                                    ? "performance"
                                    : "absolute"
                            )
                        }
                    >
                        {displayMode === "absolute"
                            ? "Absolute €"
                            : "Performance %"}
                    </Button>



                    {redesign && (
                        <Button
                            size="sm"
                            variant={showAverage ? "default" : "secondary"}
                            aria-pressed={showAverage}
                            title="Show the average over the range on screen"
                            onClick={() => setShowAverage(!showAverage)}
                        >
                            Avg
                        </Button>
                    )}

                    {/* Date range */}
                    <ToggleGroup
                        type="single"
                        value={effectiveRange}
                        onValueChange={(value) => {
                            if (value) {
                                setTimeRange(
                                    value as TimeRange
                                );
                            }
                        }}
                        variant="outline"
                        className="
        [&_[data-state=on]]:bg-primary
        [&_[data-state=on]]:text-primary-foreground
        [&_[data-state=on]]:border-primary
    "
                    >
                        {redesign && (
                            <ToggleGroupItem
                                value="1d"
                                disabled={!oneDayReady}
                                title={oneDayReady ? "Today since midnight" : "Not enough prices yet today for a 1D chart"}
                                className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                            >
                                1D
                            </ToggleGroupItem>
                        )}
                        <ToggleGroupItem
                            value="7d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            1W
                        </ToggleGroupItem>

                        <ToggleGroupItem
                            value="30d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            1M
                        </ToggleGroupItem>

                        <ToggleGroupItem
                            value="90d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            3M
                        </ToggleGroupItem>

                        <ToggleGroupItem
                            value="180d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            6M
                        </ToggleGroupItem>

                        <ToggleGroupItem
                            value="365d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            1Y
                        </ToggleGroupItem>

                        <ToggleGroupItem
                            value="1825d"
                            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary"
                        >
                            5Y
                        </ToggleGroupItem>
                    </ToggleGroup>
                </CardAction>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 px-2 pb-2 sm:px-4">
                <ChartContainer
                    config={chartConfig}
                    className="aspect-auto h-full w-full"
                >
                    <AreaChart
                        data={filteredData}
                    >
                        <defs>
                            <linearGradient id="fill-gold" x1="0" y1="0" x2="0" y2="1">
                                <stop
                                    offset="5%"
                                    stopColor="var(--color-gold)"
                                    stopOpacity={1.0}
                                />
                                <stop
                                    offset="95%"
                                    stopColor="var(--color-gold)"
                                    stopOpacity={0.1}
                                />
                            </linearGradient>
                            <linearGradient id="fill-silver" x1="0" y1="0" x2="0" y2="1">
                                <stop
                                    offset="5%"
                                    stopColor="var(--color-silver)"
                                    stopOpacity={0.8}
                                />
                                <stop
                                    offset="95%"
                                    stopColor="var(--color-silver)"
                                    stopOpacity={0.1}
                                />
                            </linearGradient>
                            <linearGradient id="fill-platinum" x1="0" y1="0" x2="0" y2="1">
                                <stop
                                    offset="5%"
                                    stopColor="var(--color-platinum)"
                                    stopOpacity={0.8}
                                />
                                <stop
                                    offset="95%"
                                    stopColor="var(--color-platinum)"
                                    stopOpacity={0.1}
                                />
                            </linearGradient>
                            <linearGradient id="fill-palladium" x1="0" y1="0" x2="0" y2="1">
                                <stop
                                    offset="5%"
                                    stopColor="var(--color-palladium)"
                                    stopOpacity={0.8}
                                />
                                <stop
                                    offset="95%"
                                    stopColor="var(--color-palladium)"
                                    stopOpacity={0.1}
                                />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false}/>
                        <YAxis
                            tickLine={false}
                            axisLine={false}
                            domain={yDomain}
                            tickFormatter={(value) => {

                                if (displayMode === "performance") {
                                    return `${value.toFixed(0)}%`;
                                }

                                return `€${Intl.NumberFormat(
                                    "en",
                                    {
                                        notation: "compact",
                                        maximumFractionDigits: 1
                                    }
                                ).format(value)}`;
                            }}
                        />
                        <XAxis
                            dataKey="date"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            minTickGap={32}
                            tickFormatter={(value) => {
                                const date = new Date(value)
                                if (effectiveRange === "1d") return date.toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })
                                // Past a year, "Mar 3" is ambiguous: show month and year instead.
                                return effectiveRange === "365d" || effectiveRange === "1825d"
                                    ? date.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
                                    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                            }}
                        />
                        {displayMode === "performance" && (
                            <ReferenceLine y={0}/>
                        )}
                        {averages.map((avg) => (
                            <ReferenceLine
                                key={`avg-${avg.metal}`}
                                y={avg.value}
                                stroke={chartConfig[avg.metal].color}
                                strokeDasharray="4 4"
                                strokeOpacity={0.9}
                                ifOverflow="extendDomain"
                                label={{
                                    value: `avg ${displayMode === "performance" ? `${avg.value >= 0 ? "+" : ""}${avg.value.toFixed(1)}%` : `€${Intl.NumberFormat("en", {maximumFractionDigits: 0}).format(avg.value)}`}`,
                                    position: "insideTopLeft",
                                    fill: "var(--muted-foreground)",
                                    fontSize: 11,
                                }}
                            />
                        ))}
                        <ChartTooltip
                            cursor={false}
                            itemSorter={(item) =>
                                chartMetalKeys.indexOf(String(item.dataKey) as ChartMetalKey)
                            }
                            content={
                                <ChartTooltipContent
                                    labelFormatter={(value) => {
                                        if (effectiveRange === "1d") return new Date(value as string).toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })
                                        return new Date(value as string | number | Date).toLocaleDateString(
                                            "en-US",
                                            {
                                                month: "short",
                                                day: "numeric",
                                                year: "numeric",
                                            }
                                        )
                                    }}
                                    formatter={(value, name) => {
                                        const labels = {
                                            gold: "Gold: ",
                                            silver: "Silver: ",
                                            platinum: "Platinum: ",
                                            palladium: "Palladium: ",
                                        };
                                        const numericValue = Number(value);

                                        const change = numericValue;

                                        const formattedValue =
                                            displayMode === "performance"
                                                ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`
                                                : `€${numericValue.toFixed(2)}`;

                                        return [
                                            labels[name as ChartMetalKey],
                                            formattedValue,
                                        ];
                                    }}
                                    indicator="dot"
                                />
                            }
                        />
                        {
                            chartMetalKeys.map((metal) => {

                                if (chartMode === "selected" && selectedMetal?.toLowerCase() !== metal) {
                                    return null;
                                }

                                return (
                                    <Area
                                        key={metal}
                                        dataKey={metal}
                                        type="natural"
                                        stroke={chartConfig[metal].color}
                                        fill={`url(#fill-${metal})`}
                                        connectNulls
                                    />
                                );

                            })}
                    </AreaChart>
                </ChartContainer>
            </CardContent>
        </Card>
    )
}
