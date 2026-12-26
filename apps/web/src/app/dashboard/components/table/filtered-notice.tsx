import { Button } from "@/components/ui/button"

interface FilteredNoticeProps {
    shown: number
    total: number
    /** The list holds products "Show all" would not: hidden variants or other metals. */
    beyond?: boolean
    onShowAll: () => void
}

/** Says that a search or filter is hiding products, so a short table is not mistaken for missing ones. */
export function FilteredNotice({ shown, total, beyond, onShowAll }: FilteredNoticeProps) {
    // A search can reach variants that the unfiltered table leaves out, so it can match more than `total`.
    const all = Math.max(shown, total)
    return (
        <div role="status" className="bg-muted flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm">
            <span className="tabular-nums">
                {beyond
                    ? `Showing ${shown} ${shown === 1 ? "product" : "products"}`
                    : `Showing ${shown} of ${all} ${all === 1 ? "product" : "products"}`}
            </span>
            <Button variant="outline" size="sm" className="h-8 cursor-pointer phone:h-[44px]" onClick={onShowAll}>
                {beyond ? "Clear search" : "Show all"}
            </Button>
        </div>
    )
}
