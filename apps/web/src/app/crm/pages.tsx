import { Navigate, useLocation } from "react-router-dom"
import { useMyPermissions } from "@/api/permissions.api"
import { LoadingSpinner } from "@/components/ui/loading-spinner"
import { CustomersContent } from "@/app/customers/page"
import { CustomerOrdersContent } from "@/app/customer-orders/page"
import { InvoicesContent } from "@/app/invoices/page"
import { DocumentsContent } from "./documents/documents-content"
import { ImportHubContent } from "@/app/import/page"
import TradesheetsPage from "@/app/tradesheets/page"
import { CrmImportShell, CrmShell } from "./crm-shell"
import { defaultCrmTab, importEntry, legacyCrmPath } from "./crm-tabs"

export function CrmCustomersTab() {
    return (
        <CrmShell active="customers">
            <CustomersContent />
        </CrmShell>
    )
}

export function CrmCustomerOrdersTab() {
    return (
        <CrmShell active="customer-orders">
            <CustomerOrdersContent />
        </CrmShell>
    )
}

export function CrmInvoicesTab() {
    return (
        <CrmShell active="invoices">
            <InvoicesContent />
        </CrmShell>
    )
}

export function CrmDocumentsTab() {
    return (
        <CrmShell active="documents">
            <DocumentsContent />
        </CrmShell>
    )
}

export function CrmImportPage() {
    return (
        <CrmImportShell>
            <div className="px-4 lg:px-6">
                <ImportHubContent />
            </div>
        </CrmImportShell>
    )
}

export function CrmTradesheetsPage() {
    return (
        <CrmImportShell>
            <div className="px-4 lg:px-6">
                <TradesheetsPage embedded />
            </div>
        </CrmImportShell>
    )
}

/** /crm: the first tab this person may open, or the import area, or the "no access" page. */
export function CrmIndex() {
    const { can, isPending } = useMyPermissions()
    if (isPending) {
        return (
            <div className="flex h-svh items-center justify-center">
                <LoadingSpinner />
            </div>
        )
    }
    const target = defaultCrmTab(can)?.path ?? importEntry(can)?.path ?? "/errors/forbidden"
    return <Navigate to={target} replace />
}

/** An old address (/customers/12?x=1 ...) sent to its place under /crm, id and query string kept. */
export function LegacyRedirect() {
    const { pathname, search, hash } = useLocation()
    return <Navigate to={legacyCrmPath(pathname, search, hash) ?? "/crm"} replace />
}
