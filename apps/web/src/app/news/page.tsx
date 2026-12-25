import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { NEWS_METALS, NEWS_THEMES, NEWS_THEME_LABELS, type NewsMetal, type NewsTheme } from "@goldilocks/shared-types"
import { useNewsApi } from "@/api/news.api"
import { queryKeys } from "@/lib/query-keys"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

const METAL_LABELS: Record<NewsMetal, string> = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" }

const when = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" })

function Filter<T extends string>({ label, all, options, value, onChange }: {
    label: string
    all: string
    options: [T, string][]
    value: T | null
    onChange: (value: T | null) => void
}) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {([[null, all], ...options] as [T | null, string][]).map(([key, text]) => (
                <Button
                    key={text}
                    type="button"
                    size="sm"
                    variant={value === key ? "default" : "outline"}
                    aria-pressed={value === key}
                    className="cursor-pointer"
                    onClick={() => onChange(key)}
                >
                    {text}
                </Button>
            ))}
        </div>
    )
}

export default function NewsPage() {
    const api = useNewsApi()
    const { data, isPending, isError } = useQuery({ queryKey: queryKeys.news, queryFn: api.list, refetchInterval: 10 * 60_000 })
    const [metal, setMetal] = useState<NewsMetal | null>(null)
    const [theme, setTheme] = useState<NewsTheme | null>(null)

    const items = data?.items.filter((i) => (!metal || i.metals.includes(metal)) && (!theme || i.themes.includes(theme))) ?? []

    return (
        <BaseLayout title="Market news" description="Headlines from public news feeds. Each link opens the publisher's own page.">
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 lg:px-6">
                <div className="space-y-2">
                    <Filter label="Metal" all="All metals" options={NEWS_METALS.map((m) => [m, METAL_LABELS[m]])} value={metal} onChange={setMetal} />
                    <Filter label="Topic" all="All topics" options={NEWS_THEMES.map((t) => [t, NEWS_THEME_LABELS[t]])} value={theme} onChange={setTheme} />
                </div>

                {data?.fetchedAt && (
                    <p className="text-muted-foreground text-xs">
                        Last read {when.format(new Date(data.fetchedAt))} (Dublin).
                        {data.unavailable.length > 0 && ` No answer from: ${data.unavailable.join(", ")}.`}
                    </p>
                )}

                {isPending ? (
                    <Skeleton className="h-64" />
                ) : isError && !data ? (
                    <p className="text-destructive text-sm" role="alert">The news could not be loaded. Try again in a few minutes.</p>
                ) : !items.length ? (
                    <p className="text-muted-foreground text-sm">
                        {data?.items.length ? "No headlines match these filters." : "No headlines yet: the news sources have not answered."}
                    </p>
                ) : (
                    <ul className="bg-card divide-y rounded-xl border">
                        {items.map((item) => (
                            <li key={item.url} className="space-y-1.5 p-4 wrap-anywhere">
                                <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                                    {item.title}
                                    <ExternalLink className="text-muted-foreground ml-1.5 inline size-3.5" aria-hidden />
                                </a>
                                {item.excerpt && <p className="text-muted-foreground text-sm">{item.excerpt}</p>}
                                <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                                    <span>
                                        {item.source}
                                        {item.publishedAt && ` · ${when.format(new Date(item.publishedAt))}`}
                                    </span>
                                    {item.metals.map((m) => <Badge key={m} variant="secondary">{METAL_LABELS[m]}</Badge>)}
                                    {item.themes.map((t) => <Badge key={t} variant="outline">{NEWS_THEME_LABELS[t]}</Badge>)}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </BaseLayout>
    )
}
