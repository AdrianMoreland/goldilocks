import { Link } from "react-router-dom"
import { ArrowLeft, Boxes, Download, ListChecks, type LucideIcon } from "lucide-react"
import type { PermissionKey } from "@goldilocks/shared-types"
import { useMyPermissions } from "@/api/permissions.api"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { features } from "@/config/features"
import { pageName } from "@/config/page-names"
import { cn } from "@/lib/utils"
import { importEntry, visibleCrmTabs, type CrmTab } from "./crm-tabs"

export interface CrossLink {
    label: string
    to: string
    icon: LucideIcon
    page: PermissionKey
}

/** Where the redesign's Orders and Inventory pages live; both only exist with the redesign on. */
export const ORDERS_LINK: CrossLink = { label: "Orders", to: "/orders", icon: ListChecks, page: "page.orders" }
export const INVENTORY_LINK: CrossLink = { get label() { return pageName("Inventory") }, to: "/inventory", icon: Boxes, page: "page.inventory" }

/** Small outline buttons to neighbouring pages. A link the person cannot open is not shown. */
export function CrossLinks({ links }: { links: CrossLink[] }) {
    const { can } = useMyPermissions()
    const shown = features.redesign ? links.filter((link) => can(link.page)) : []
    if (shown.length === 0) return null
    return (
        <div className="flex flex-wrap items-center gap-2">
            {shown.map((link) => (
                <Button key={link.to} variant="outline" size="sm" asChild>
                    <Link to={link.to}>
                        <link.icon className="size-4" />
                        {link.label}
                    </Link>
                </Button>
            ))}
        </div>
    )
}

/** Underline tabs from md up; a full-width segmented control below it. Both are real links, so a tab opens in a new browser tab too. */
function SectionTabs<Id extends string>({ tabs, active, label }: { tabs: CrmTab<Id>[]; active: Id; label: string }) {
    return (
        <nav aria-label={label}>
            <div className="border-border hidden gap-1 border-b md:flex">
                {tabs.map((t) => (
                    <Link
                        key={t.id}
                        to={t.path}
                        aria-current={t.id === active ? "page" : undefined}
                        className={cn(
                            "-mb-px border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                            t.id === active ? "border-primary text-foreground" : "text-muted-foreground hover:text-foreground border-transparent",
                        )}
                    >
                        {t.label}
                    </Link>
                ))}
            </div>
            <div className="bg-muted flex w-full rounded-lg p-1 md:hidden">
                {tabs.map((t) => (
                    <Link
                        key={t.id}
                        to={t.path}
                        aria-current={t.id === active ? "page" : undefined}
                        className={cn(
                            "flex-1 rounded-md px-1 py-1.5 text-center text-xs font-medium whitespace-nowrap transition-colors",
                            t.id === active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {t.label}
                    </Link>
                ))}
            </div>
        </nav>
    )
}

/** The one CRM header: title, the Import button, the tabs this person may open and the neighbouring-page buttons. */
export function CrmShell({ active, children }: { active: string; children: React.ReactNode }) {
    const { can } = useMyPermissions()
    const entry = importEntry(can)
    const tabs = visibleCrmTabs(can)
    return (
        <BaseLayout
            title={pageName("CRM")}
            description="Customers, their orders and Zoho invoices. Customer data stays inside Goldilocks."
            headerActions={() =>
                entry ? (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="outline" size="icon" aria-label="Import" asChild>
                                <Link to={entry.path}>
                                    <Download className="size-4" />
                                </Link>
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Import</TooltipContent>
                    </Tooltip>
                ) : null
            }
        >
            <div className="space-y-4 px-4 lg:px-6">
                <SectionTabs tabs={tabs} active={active} label={`${pageName("CRM")} sections`} />
                <CrossLinks links={[ORDERS_LINK, INVENTORY_LINK]} />
            </div>
            {children}
        </BaseLayout>
    )
}

/**
 * The import area behind the CRM header button, with a way back. No tab row of its own: the import hub already has its
 * sub-tabs (the trade sheet upload is the first). Someone with only the trade sheet permission lands on that upload alone.
 */
export function CrmImportShell({ children }: { children: React.ReactNode }) {
    return (
        <BaseLayout
            title="Import"
            description="Drop a file: Goldilocks shows what will change before anything is saved"
            headerActions={() => (
                <Button variant="ghost" size="sm" asChild>
                    <Link to="/crm">
                        <ArrowLeft className="size-4" /> {pageName("CRM")}
                    </Link>
                </Button>
            )}
        >
            {children}
        </BaseLayout>
    )
}
