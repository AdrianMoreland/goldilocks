import * as React from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { BookOpen, Package, Sparkles, SlidersHorizontal, SquarePen, UserRound } from "lucide-react"
import { CustomerListResponseSchema, kbArticlePath, productSearch, searchKb } from "@goldilocks/shared-types"
import { CommandGroup, CommandItem } from "@/components/ui/command"
import { useApiClient } from "@/api/api-client"
import { useMarketDataApi } from "@/api/market-data.api"
import { useMyPermissions } from "@/api/permissions.api"
import { useAuth } from "@/contexts/auth-context"
import { useAssistantAccess } from "@/hooks/use-assistant-access.hook"
import { useKnowledgeLibrary } from "@/hooks/use-knowledge.hook"
import { buildDisplayProducts, type DisplayProduct } from "@/app/dashboard/components/table/product-grouping"
import { formatPrice, formatSnapshotTime } from "@/app/dashboard/utils/formatters"
import { feeProducts } from "@/lib/card-fee"
import { askPricing, tableCardFee, type PricingRequest } from "@/lib/pricing-request"
import { queryKeys } from "@/lib/query-keys"
import { useGoneEntries } from "@/app/dashboard/components/pricing-tools/use-gone-entries"
import { readSpotOverrides } from "@/lib/spot-overrides"

/** A result found by this file's own search: its value starts with this, so the palette's matcher leaves it listed. */
export const FOUND = "found:"

const LIMIT = 5
const CUSTOMER_PAUSE_MS = 300
const METALS = { GOLD: "Gold", SILVER: "Silver", PLATINUM: "Platinum", PALLADIUM: "Palladium" } as const

interface Props {
    query: string
    /** Closes the palette. */
    close: () => void
    itemClass: string
}

/**
 * Search everything (`preview.v20`): actions, procedures, products and customers under the pages. Mounted only while
 * the palette is open, so nothing is fetched before that. None of what is found here is remembered under "Recent".
 */
export function SearchEverything(props: Props) {
    const { capabilities } = useAuth()
    const { can } = useMyPermissions()
    const typed = props.query.trim().length > 0
    return (
        <>
            <Actions {...props} />
            {typed && capabilities.pricingWorkbook && can("page.dashboard") && <Products {...props} />}
            {typed && can("page.knowledge") && <Procedures {...props} />}
            {can("page.customers") && <Customers {...props} />}
        </>
    )
}

function useGo(close: () => void) {
    const navigate = useNavigate()
    return (url: string, request?: PricingRequest) => {
        close()
        if (request) askPricing(request)
        navigate(url)
    }
}

function Actions({ close, itemClass }: Props) {
    const { capabilities, isAdmin, user } = useAuth()
    const { can } = useMyPermissions()
    const { ask } = useAssistantAccess()
    const go = useGo(close)
    const cogGone = useGoneEntries().settings
    const pricing = capabilities.pricingWorkbook && can("page.dashboard")
    const assistant = ask && can("page.assistant")
    // The same rule as the Pricing page's own switches; the API enforces it.
    const modes = pricing && (isAdmin || user?.role === "MANAGER")
    if (!pricing && !assistant) return null

    return (
        <CommandGroup heading="Actions">
            {pricing && (
                <CommandItem value="Start a quote" keywords={["new quote", "trade", "customer price", "buyback"]} onSelect={() => go("/dashboard", { kind: "quote" })} className={itemClass}>
                    <SquarePen />
                    Start a quote
                </CommandItem>
            )}
            {assistant && (
                <CommandItem value="Ask the assistant" keywords={["question", "help", "ai", "chat"]} onSelect={() => go("/assistant")} className={itemClass}>
                    <Sparkles />
                    Ask the assistant
                </CommandItem>
            )}
            {modes && (
                <CommandItem value="Change the market mode" keywords={["weekend", "volatile", "metal shortage"]} onSelect={() => go("/dashboard", { kind: "market-mode", button: cogGone })} className={itemClass}>
                    <SlidersHorizontal />
                    Change the market mode
                </CommandItem>
            )}
        </CommandGroup>
    )
}

/** The Price and Buyback the Pricing table shows: the same cached answer, with its card fee when that is on. */
function Products({ query, close, itemClass }: Props) {
    const { user } = useAuth()
    const { getMarketData } = useMarketDataApi()
    const { pathname } = useLocation()
    const go = useGo(close)
    const onPricing = pathname === "/dashboard"
    const { data, isError } = useQuery({
        queryKey: queryKeys.marketData.all,
        queryFn: () => getMarketData({ quiet: true }),
        // On Pricing the table owns this answer (a held spot is worked into it), so it is not fetched again from here.
        staleTime: onPricing ? Infinity : 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    })
    // Away from Pricing the cached answer may be at the live spot while Pricing holds another: then no figures.
    const [held] = React.useState(() => readSpotOverrides(user?.id) ?? {})
    const fee = tableCardFee()
    const products = React.useMemo(() => {
        const listed = data?.products ?? []
        return buildDisplayProducts(fee ? feeProducts(listed) : listed)
    }, [data, fee])
    const matches = productSearch(query)
    const found = products
        .filter((p) => matches({ name: p.name, sku: p.sku, metalType: p.metalType, category: p.productType }))
        .slice(0, LIMIT)

    if (isError) return <Note heading="Products">Prices could not be loaded.</Note>
    if (found.length === 0) return null

    const figures = (p: DisplayProduct) =>
        !onPricing && held[p.metalType] !== undefined ? (
            <span>Spot held: open to see</span>
        ) : (
            <>
                <span style={{ color: "var(--price-text)" }}>Price {formatPrice(p.priceSell)}</span>
                <span style={{ color: "var(--buyback-text)" }}>Buyback {formatPrice(p.priceBuy)}</span>
            </>
        )

    return (
        <CommandGroup heading={data?.snapshotAt ? `Products · prices as of ${formatSnapshotTime(data.snapshotAt)}` : "Products"}>
            {found.map((p) => (
                <CommandItem key={p.id} value={`${FOUND}product ${p.id}`} onSelect={() => go("/dashboard", { kind: "product", sku: p.sku, metalType: p.metalType })} className={itemClass}>
                    <Package />
                    <span className="flex min-w-0 flex-1 flex-col py-1 sm:flex-row sm:items-center sm:gap-2">
                        <span className="min-w-0 flex-1 truncate">
                            {p.name} <span className="text-muted-foreground text-xs">{METALS[p.metalType]}</span>
                        </span>
                        <span className="flex gap-2 text-xs font-semibold tabular-nums">{figures(p)}</span>
                    </span>
                </CommandItem>
            ))}
        </CommandGroup>
    )
}

function Procedures({ query, close, itemClass }: Props) {
    const { library } = useKnowledgeLibrary()
    const go = useGo(close)
    const hits = React.useMemo(() => searchKb(library.searchIndex, query, LIMIT), [library, query])
    if (hits.length === 0) return null

    return (
        <CommandGroup heading="Procedures">
            {hits.map((hit) => (
                <CommandItem key={`${hit.slug}#${hit.sectionAnchor ?? ""}`} value={`${FOUND}procedure ${hit.slug}#${hit.sectionAnchor ?? ""}`} onSelect={() => go(kbArticlePath(hit.slug, hit.sectionAnchor))} className={itemClass}>
                    <BookOpen />
                    <span className="min-w-0 flex-1 truncate">
                        {hit.title}
                        {hit.sectionHeading && <span className="text-muted-foreground"> · {hit.sectionHeading}</span>}
                    </span>
                </CommandItem>
            ))}
        </CommandGroup>
    )
}

/**
 * The name typed goes in the POST body only. The request is quiet, so a failure writes nothing to the error log, and
 * neither the names nor what was typed are kept once the palette closes.
 */
function Customers({ query, close, itemClass }: Props) {
    const client = useApiClient()
    const go = useGo(close)
    const term = query.trim().slice(0, 80)
    const [settled, setSettled] = React.useState("")
    React.useEffect(() => {
        const timer = window.setTimeout(() => setSettled(term), CUSTOMER_PAUSE_MS)
        return () => window.clearTimeout(timer)
    }, [term])
    const ready = settled.length >= 2 && settled === term
    const { data, isError } = useQuery({
        queryKey: ["search-customers", settled],
        queryFn: () => client.post("/customers/search", { q: settled, limit: LIMIT }, CustomerListResponseSchema, { quiet: true }),
        enabled: ready,
        gcTime: 0,
        retry: false,
    })

    if (!ready) return null
    if (isError) return <Note heading="Customers">Customers could not be searched.</Note>
    if (!data?.rows.length) return null

    return (
        <CommandGroup heading="Customers">
            {data.rows.map((customer) => (
                <CommandItem key={customer.id} value={`${FOUND}customer ${customer.id}`} onSelect={() => go(`/crm/customers/${customer.id}`)} className={itemClass}>
                    <UserRound />
                    <span className="min-w-0 flex-1 truncate">{customer.name}</span>
                </CommandItem>
            ))}
        </CommandGroup>
    )
}

function Note({ heading, children }: { heading: string; children: React.ReactNode }) {
    return (
        <CommandGroup heading={heading} forceMount>
            <p className="text-muted-foreground px-2 py-1 text-xs">{children}</p>
        </CommandGroup>
    )
}
