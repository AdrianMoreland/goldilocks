import { useId, useState, type ReactNode } from "react"
import { ChevronDown, SlidersHorizontal } from "lucide-react"
import { cn } from "@/lib/utils"
import type { MetalType } from "@/lib/types"
import { formatMetalName, formatSpot } from "../../utils/formatters"

interface QuoteAdjustProps {
    /** The metals quoted at a typed spot: said while the section is closed too, so a typed spot is never out of sight. */
    ownSpots: { metal: MetalType; spot: number }[]
    children: ReactNode
}

/** The Quote panel's "Adjust" section (switch v10): what is rarely changed, closed until asked for. */
export function QuoteAdjust({ ownSpots, children }: QuoteAdjustProps) {
    const [open, setOpen] = useState(false)
    const bodyId = useId()

    return (
        <div className="flex flex-col gap-2">
            <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? bodyId : undefined}
                onClick={() => setOpen(!open)}
                className="text-muted-foreground hover:text-foreground hover:bg-muted flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border text-sm font-semibold transition-colors"
            >
                <SlidersHorizontal className="size-4" aria-hidden /> Adjust
                <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
            </button>
            {ownSpots.length > 0 && (
                <p className="text-center text-xs font-semibold text-[var(--tab-accent-text)]">
                    Your own spot: {ownSpots.map(({ metal, spot }) => `${formatMetalName(metal)} ${formatSpot(metal, spot)}/oz`).join(", ")}
                </p>
            )}
            {open && (
                <div id={bodyId} className="flex flex-col gap-3">
                    {children}
                </div>
            )}
        </div>
    )
}
