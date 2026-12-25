import { useQuery } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { Link } from "react-router-dom"
import type { MetalType, MorningBrief, MorningSpot } from "@goldilocks/shared-types"
import { useMorningBriefApi } from "@/api/morning-brief.api"
import { useAuth } from "@/contexts/auth-context"
import { features } from "@/config/features"
import { queryKeys } from "@/lib/query-keys"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Skeleton } from "@/components/ui/skeleton"

const METAL_LABELS: Record<MetalType, string> = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" }

const DUBLIN = "Europe/Dublin"
const when = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: DUBLIN })
const day = new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
const eur = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })
const signed = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", signDisplay: "exceptZero" })
const percent = new Intl.NumberFormat("en-IE", { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero" })

function Section({ title, to, linkText, children }: { title: string; to?: string; linkText?: string; children: React.ReactNode }) {
    return (
        <section className="bg-card min-w-0 space-y-3 rounded-xl border p-4">
            <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{title}</h2>
                {to && <Link to={to} className="text-muted-foreground shrink-0 text-sm hover:underline">{linkText}</Link>}
            </div>
            {children}
        </section>
    )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground text-sm">{children}</p>

function Spot({ spot }: { spot: MorningSpot }) {
    const { change, changePercent } = spot
    return (
        <div className="min-w-0 space-y-0.5">
            <p className="text-muted-foreground text-sm">{METAL_LABELS[spot.metalType]}</p>
            <p className="text-lg font-semibold tabular-nums">{eur.format(spot.priceEur)}</p>
            {change !== null && changePercent !== null ? (
                <p className={`text-sm tabular-nums ${change < 0 ? "text-destructive" : ""}`}>
                    {signed.format(change)} ({percent.format(changePercent)}%)
                </p>
            ) : (
                <p className="text-muted-foreground text-sm">No move to show</p>
            )}
            <p className="text-muted-foreground text-xs">
                Price of {when.format(new Date(spot.asOf))}
                {spot.closeDate && `, close of ${day.format(new Date(spot.closeDate))}`}
            </p>
        </div>
    )
}

function Sections({ brief }: { brief: MorningBrief }) {
    const { spot, news, collections, sheetTasks, todos } = brief
    const ordersLink = features.redesign ? "/orders" : undefined

    if (!spot && !news && !collections && !sheetTasks && !todos) {
        return <Empty>Your role has no access to the pages the brief reads from. An admin can change that in Roles &amp; permissions.</Empty>
    }

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            {spot && (
                <div className="lg:col-span-2">
                    <Section title="Spot per troy ounce and move since the last close" to="/dashboard" linkText="Pricing">
                        {spot.length ? (
                            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                                {spot.map((s) => <Spot key={s.metalType} spot={s} />)}
                            </div>
                        ) : (
                            <Empty>No stored prices yet.</Empty>
                        )}
                    </Section>
                </div>
            )}

            {collections && (
                <Section title={`Ready to collect (${collections.total})`} to={ordersLink} linkText="Orders">
                    {collections.rows.length ? (
                        <ul className="divide-y">
                            {collections.rows.map((c) => (
                                <li key={c.id} className="py-2 text-sm wrap-anywhere">
                                    <p className="font-medium">{c.client}</p>
                                    <p className="text-muted-foreground">
                                        {c.qty ? `${c.qty} × ` : ""}{c.product} · {c.reference}
                                        {c.branchCode && ` · ${c.branchCode}`} · {c.checksDone} of 3 bag checks
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty>Nothing is ready to collect.</Empty>
                    )}
                    <p className="text-muted-foreground text-xs">
                        {collections.total > collections.rows.length && `${collections.total - collections.rows.length} more on the Orders page. `}
                        {collections.coming} paid and on the way. Orders have no collection date, so these are all that can be handed over.
                    </p>
                </Section>
            )}

            {todos && (
                <Section title={`Your to-dos due (${todos.length})`} to="/notebook" linkText="Notebook">
                    {todos.length ? (
                        <ul className="divide-y">
                            {todos.map((t) => (
                                <li key={t.id} className="py-2 text-sm wrap-anywhere">
                                    <p>{t.text}</p>
                                    <p className="text-muted-foreground text-xs">
                                        Due {when.format(new Date(t.dueAt))}
                                        {t.contactName && ` · ${t.contactName}`}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty>Nothing due today.</Empty>
                    )}
                </Section>
            )}

            {sheetTasks && (
                <Section title={`Open sheet updates (${sheetTasks.total})`} to={ordersLink} linkText="Orders">
                    {sheetTasks.rows.length ? (
                        <ul className="divide-y">
                            {sheetTasks.rows.map((t) => (
                                <li key={t.id} className="py-2 text-sm wrap-anywhere">
                                    <p className="font-medium">{t.client} · {t.reference}</p>
                                    <p className="text-muted-foreground">{t.sheet}: {t.what}</p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty>No sheet updates are waiting.</Empty>
                    )}
                    {sheetTasks.total > sheetTasks.rows.length && (
                        <p className="text-muted-foreground text-xs">{sheetTasks.total - sheetTasks.rows.length} more on the Orders page.</p>
                    )}
                </Section>
            )}

            {news && (
                <Section title="Market headlines" to="/news" linkText="All news">
                    {news.length ? (
                        <ul className="divide-y">
                            {news.map((item) => (
                                <li key={item.url} className="py-2 text-sm wrap-anywhere">
                                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                                        {item.title}
                                        <ExternalLink className="text-muted-foreground ml-1.5 inline size-3.5" aria-hidden />
                                    </a>
                                    <p className="text-muted-foreground text-xs">
                                        {item.source}
                                        {item.publishedAt && ` · ${when.format(new Date(item.publishedAt))}`}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty>No headlines yet.</Empty>
                    )}
                </Section>
            )}
        </div>
    )
}

export default function MorningBriefPage() {
    const api = useMorningBriefApi()
    const { user } = useAuth()
    const { data, isPending, isError } = useQuery({ queryKey: queryKeys.morningBrief(user?.id ?? ""), queryFn: api.get, refetchInterval: 5 * 60_000 })

    return (
        <BaseLayout title="Morning brief" description="Spot, overnight move, headlines, collections and tasks, taken from the pages you can already open.">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 lg:px-6">
                {data && <p className="text-muted-foreground text-xs">As of {when.format(new Date(data.asOf))} (Dublin).</p>}
                {isPending ? (
                    <Skeleton className="h-64" />
                ) : !data ? (
                    <p className="text-destructive text-sm" role="alert">The brief could not be loaded. Try again in a few minutes.</p>
                ) : (
                    <>
                        {isError && <p className="text-destructive text-sm" role="alert">Could not refresh; this is the last copy.</p>}
                        <Sections brief={data} />
                    </>
                )}
            </div>
        </BaseLayout>
    )
}
