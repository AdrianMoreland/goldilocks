import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * A two-way switch as one button, like the spot chart's "Selected / Absolute €": it shows the view in use and flips
 * to the other on click. The first option is the resting state (muted); the second is filled, so a changed view
 * stands out.
 */
export function FlipButton<T extends string>({ options, value, onChange, className }: { options: [{ value: T; label: string }, { value: T; label: string }]; value: T; onChange: (v: T) => void; className?: string }) {
    const [a, b] = options
    const current = value === b.value ? b : a
    const other = value === b.value ? a : b
    return (
        <Button
            type="button"
            size="sm"
            variant={value === b.value ? "default" : "secondary"}
            className={cn("h-8 cursor-pointer px-3 text-xs", className)}
            title={`Switch to ${other.label}`}
            aria-label={`${current.label}. Switch to ${other.label}`}
            onClick={() => onChange(other.value)}
        >
            {current.label}
        </Button>
    )
}
