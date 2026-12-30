import { Link } from "react-router-dom"
import { HandCoins, MessageCircleQuestion, Package, ReceiptText, UserSearch, type LucideIcon } from "lucide-react"
import { useMyPermissions } from "@/api/permissions.api"
import { RequireCapability } from "@/components/auth/require-auth"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Skeleton } from "@/components/ui/skeleton"
import { features, preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useAssistantAccess } from "@/hooks/use-assistant-access.hook"
import { askPricing, type PricingRequest } from "@/lib/pricing-request"
import { NotebookBlock } from "./notebook-block"
import { OrdersBlock } from "./orders-block"
import { StatusLine } from "./status-line"

interface Action {
    title: string
    hint: string
    to: string
    icon: LucideIcon
    /** What Pricing shows on arrival. */
    ask?: PricingRequest
}

/** The buttons this person may use. Hiding is a courtesy: each page and API call checks access itself. */
function useActions(): Action[] {
    const { can } = useMyPermissions()
    const { capabilities } = useAuth()
    const { ask } = useAssistantAccess()
    const actions: (Action | false)[] = [
        can("page.dashboard") && { title: "New quote", hint: "Prices on Pricing", to: "/dashboard", icon: ReceiptText },
        can("page.dashboard") && { title: "Buy something in", hint: "Buyback prices on Pricing", to: "/dashboard", icon: HandCoins, ask: { kind: "quote", side: "selling" } },
        can("page.customers")
            ? { title: "Find a customer", hint: "Search the customer list", to: "/crm/customers", icon: UserSearch }
            : features.redesign && can("page.inventory") && { title: "Check stock", hint: "Bars and coins by branch", to: "/inventory", icon: Package },
        ask && capabilities.assistant && can("page.assistant")
            ? { title: "Ask a question", hint: "Ask the assistant", to: "/assistant", icon: MessageCircleQuestion }
            : can("page.knowledge") && { title: "Ask a question", hint: "Look it up in the procedures", to: "/knowledge", icon: MessageCircleQuestion },
    ]
    return actions.filter((a): a is Action => a !== false)
}

/** `off` is what the address shows while preview v17 is off: it is not found, as before. */
export default function Today({ off }: { off: React.ReactNode }) {
    if (!preview.v17) return off
    return (
        <RequireCapability capability="pricingWorkbook">
            <TodayPage />
        </RequireCapability>
    )
}

function TodayPage() {
    const { isAdmin } = useAuth()
    const { can, isPending } = useMyPermissions()
    const actions = useActions()
    return (
        <BaseLayout title="Today" description="What to do now">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 lg:px-6">
                {isPending && !isAdmin ? (
                    <Skeleton className="h-64" />
                ) : (
                    <>
                        <nav aria-label="Start something">
                            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                                {actions.map(({ title, hint, to, icon: Icon, ask }) => (
                                    <li key={title} className="flex">
                                        <Link
                                            to={to}
                                            // Not for a click that opens another tab: this one would keep the request for later.
                                            onClick={(e) => ask && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) && askPricing(ask)}
                                            className="bg-card hover:bg-muted/50 focus-visible:ring-ring flex min-h-[112px] w-full flex-col items-start justify-center gap-1 rounded-xl border p-4 outline-none focus-visible:ring-2"
                                        >
                                            <Icon className="text-primary size-6" aria-hidden />
                                            <span className="font-semibold">{title}</span>
                                            <span className="text-muted-foreground text-xs">{hint}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                        {can("page.dashboard") && <StatusLine />}
                        {can("page.notebook") && <NotebookBlock />}
                        {features.redesign && can("page.orders") && <OrdersBlock />}
                    </>
                )}
            </div>
        </BaseLayout>
    )
}
