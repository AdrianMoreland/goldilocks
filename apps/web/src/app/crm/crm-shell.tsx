import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Boxes, Download, ListChecks, type LucideIcon } from "lucide-react"
import type { PermissionKey } from "@goldilocks/shared-types"
import { useMyPermissions } from "@/api/permissions.api"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Button } from "@/components/ui/button"
import { CountTabs } from "@/components/ui/count-tabs"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { features } from "@/config/features"
import { importEntry, visibleCrmTabs, visibleImportTabs, type CrmTab } from "./crm-tabs"

export interface CrossLink {
    label: string
    to: string
    icon: LucideIcon
    page: PermissionKey
}

/** Where the redesign's Orders and Inventory pages live; both only exist with the redesign on. */
export const ORDERS_LINK: CrossLink = { label: "Orders", to: "/orders", icon: ListChecks, page: "page.orders" }
export const INVENTORY_LINK: CrossLink = { label: "Inventory", to: "/inventory", icon: Boxes, page: "page.inventory" }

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

/** Underline tabs from md up; a full-width segmented control below it. Both are plain links to the tab's own address. */
function SectionTabs<Id extends string>({ tabs, active, label }: { tabs: CrmTab<Id>[]; active: Id; label: string }) {
    const navigate = useNavigate()
    const go = (id: string) => {
        const tab = tabs.find((t) => t.id === id)
        if (tab) navigate(tab.path)
    }
    return (
        <>
            <CountTabs className="hidden md:block" aria-label={label} value={active} onValueChange={go} items={tabs.map((t) => ({ value: t.id, label: t.label }))} />
            <Tabs className="md:hidden" value={active} onValueChange={go}>
                <TabsList aria-label={label} className="w-full">
                    {tabs.map((t) => (
                        <TabsTrigger key={t.id} value={t.id} className="flex-1 px-1 text-xs">
                            {t.label}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </>
    )
}

/** The one CRM header: title, the Import button, the tabs this person may open and the neighbouring-page buttons. */
export function CrmShell({ active, children }: { active: string; children: React.ReactNode }) {
    const { can } = useMyPermissions()
    const entry = importEntry(can)
    const tabs = visibleCrmTabs(can)
    return (
        <BaseLayout
            title="CRM"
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
                <SectionTabs tabs={tabs} active={active} label="CRM sections" />
                <CrossLinks links={[ORDERS_LINK, INVENTORY_LINK]} />
            </div>
            {children}
        </BaseLayout>
    )
}

/** The import area behind the CRM header button: Import and Trade sheets, with a way back. */
export function CrmImportShell({ active, children }: { active: string; children: React.ReactNode }) {
    const { can } = useMyPermissions()
    const tabs = visibleImportTabs(can)
    return (
        <BaseLayout
            title="Import"
            description="Drop a file: Goldilocks shows what will change before anything is saved"
            headerActions={() => (
                <Button variant="ghost" size="sm" asChild>
                    <Link to="/crm">
                        <ArrowLeft className="size-4" /> CRM
                    </Link>
                </Button>
            )}
        >
            <div className="space-y-4 px-4 lg:px-6">
                <SectionTabs tabs={tabs} active={active} label="Import sections" />
            </div>
            {children}
        </BaseLayout>
    )
}
