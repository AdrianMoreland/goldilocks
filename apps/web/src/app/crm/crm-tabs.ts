import type { PermissionKey } from "@goldilocks/shared-types"

export type CrmTabId = "customers" | "customer-orders" | "invoices" | "documents"
export type CrmImportTabId = "import" | "tradesheets"

export interface CrmTab<Id extends string> {
    id: Id
    label: string
    path: string
    /** The page permission that opens this tab (the same key the old standalone page used). */
    page: PermissionKey
}

/** In display order. Customers is the default tab. */
export const CRM_TABS: CrmTab<CrmTabId>[] = [
    { id: "customers", label: "Customers", path: "/crm/customers", page: "page.customers" },
    { id: "customer-orders", label: "Customer orders", path: "/crm/customer-orders", page: "page.customer-orders" },
    { id: "invoices", label: "Invoices", path: "/crm/invoices", page: "page.invoices" },
    { id: "documents", label: "Documents", path: "/crm/documents", page: "page.documents" },
]

export const CRM_IMPORT_TABS: CrmTab<CrmImportTabId>[] = [
    { id: "import", label: "Import", path: "/crm/import", page: "page.import" },
    { id: "tradesheets", label: "Trade sheets", path: "/crm/tradesheets", page: "page.tradesheets" },
]

type Can = (key: PermissionKey) => boolean

/** The CRM tabs this person may open, in display order. A tab they cannot open is not shown. */
export function visibleCrmTabs(can: Can): CrmTab<CrmTabId>[] {
    return CRM_TABS.filter((tab) => can(tab.page))
}

/** Where /crm lands: the first allowed tab, or null when none is allowed. */
export function defaultCrmTab(can: Can): CrmTab<CrmTabId> | null {
    return visibleCrmTabs(can)[0] ?? null
}

/** The Import and Trade sheets tabs behind the header button. */
export function visibleImportTabs(can: Can): CrmTab<CrmImportTabId>[] {
    return CRM_IMPORT_TABS.filter((tab) => can(tab.page))
}

/** Where the header's Import button goes: the first allowed import tab, or null (button hidden). */
export function importEntry(can: Can): CrmTab<CrmImportTabId> | null {
    return visibleImportTabs(can)[0] ?? null
}

/** True when the nav should offer the single CRM entry. */
export function canSeeCrm(can: Can): boolean {
    return [...CRM_TABS, ...CRM_IMPORT_TABS].some((tab) => can(tab.page))
}

const SIMPLE: Record<string, string> = {
    "/customers": "/crm/customers",
    "/invoices": "/crm/invoices",
    "/customer-orders": "/crm/customer-orders",
    "/import": "/crm/import",
    "/tradesheets": "/crm/tradesheets",
}

/**
 * Where an old address now lives, keeping the id and the query string; null when the path was never a CRM page.
 * Pass the path without any router basename.
 */
export function legacyCrmPath(pathname: string, search = "", hash = ""): string | null {
    const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
    const tail = `${search}${hash}`
    if (SIMPLE[trimmed]) return `${SIMPLE[trimmed]}${tail}`
    const detail = /^\/(customers|invoices)\/([^/]+)$/.exec(trimmed)
    if (detail) return `/crm/${detail[1]}/${detail[2]}${tail}`
    return null
}
