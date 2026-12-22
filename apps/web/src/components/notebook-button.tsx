import { NotebookPen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useMyPermissions } from "@/api/permissions.api"
import { openNotebook } from "@/lib/open-notebook"

/** Header button for the Notebook window; hidden without the page permission. */
export function NotebookButton() {
    const { can } = useMyPermissions()
    if (!can("page.notebook")) return null
    return (
        <Button variant="outline" size="sm" onClick={openNotebook} title="Notebook (N)" aria-label="Notebook (N)">
            <NotebookPen className="size-4" />
            <span className="hidden md:inline">Notebook</span>
        </Button>
    )
}
