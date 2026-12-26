import { useMyPermissions } from "@/api/permissions.api"
import { cn } from "@/lib/utils"

/**
 * A "holdings recap" to-do opens Documents, for those allowed there. A new tab, so the notebook stays as it is, and
 * a plain address: nothing about the customer goes in it.
 */
export function RecapLink({ task, narrow }: { task: string; narrow?: boolean }) {
    const { can } = useMyPermissions()
    if (!/\bholdings recap\b/i.test(task) || !can("page.documents")) return null
    return (
        <a href="/crm/documents" target="_blank" rel="noopener" className={cn("text-primary shrink-0 text-xs underline underline-offset-2", narrow && "max-md:inline-flex max-md:min-h-[44px] max-md:items-center")}>
            Open Documents
        </a>
    )
}
