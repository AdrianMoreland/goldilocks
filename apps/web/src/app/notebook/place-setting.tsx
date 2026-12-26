import { useMyPermissions } from "@/api/permissions.api"
import { Switch } from "@/components/ui/switch"
import { useNotebookPlace } from "@/lib/notebook-place"

/** A person's own choice of where the Notebook opens (`preview.v13`), remembered on this browser. */
export function NotebookPlaceSetting() {
    const { can } = useMyPermissions()
    const [place, setPlace] = useNotebookPlace()
    if (!can("page.notebook")) return null
    return (
        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-2xl border p-3">
            <span>
                <span className="block font-medium">Open the Notebook beside the page</span>
                <span className="text-muted-foreground block text-xs">Just for you, on this browser. Off: it opens in its own window.</span>
            </span>
            <Switch
                checked={place === "beside"}
                onCheckedChange={(on) => setPlace(on ? "beside" : "window")}
                className="cursor-pointer data-[state=checked]:bg-[var(--tab-accent)]"
                aria-label="Open the Notebook beside the page"
            />
        </label>
    )
}
