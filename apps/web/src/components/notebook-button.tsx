import { NotebookPen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useMyPermissions } from "@/api/permissions.api"
import { openNotebook } from "@/lib/open-notebook"

/** Header button for the Notebook window; hidden without the page permission. */
export function NotebookButton({ shortcut = false }: { shortcut?: boolean }) {
    const { can } = useMyPermissions()
    if (!can("page.notebook")) return null
    // Only a page that binds N names it.
    const label = shortcut ? "Notebook (N)" : "Notebook"
    return (
        <Button variant="outline" size="sm" onClick={openNotebook} title={label} aria-label={label}>
            <NotebookPen className="size-4" />
            <span className="hidden md:inline">Notebook</span>
        </Button>
    )
}
