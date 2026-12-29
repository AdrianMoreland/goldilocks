import type { ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import { features } from "@/config/features"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/**
 * Shared themed building blocks for the pricing-tools tabs — each tab wraps
 * its root in `style={tabThemeStyle(...)}` (see tab-theme.ts) and composes
 * these on top, so every tab gets the same pill/rounded-card language and
 * per-tab accent color the Apps Script tool used, without re-deriving it.
 */

export function FieldLabel({ children }: { children: ReactNode }) {
    return <div className="text-muted-foreground mb-1.5 text-[13px] font-semibold">{children}</div>
}

export function SectionLabel({ children }: { children: ReactNode }) {
    return <div className="text-[11px] font-bold tracking-wide text-[var(--tab-accent-text-soft)]">{children}</div>
}

export function ErrorBanner({ message, next }: { message: string; next?: string }) {
    return (
        <div
            role="alert"
            className="flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--tab-accent-text-soft)]"
            style={{ background: "var(--tab-accent-soft)" }}
        >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>
                {message}
                {next && <span className="mt-0.5 block font-semibold">{next}</span>}
            </span>
        </div>
    )
}

export function ResultHighlight({ label, value, large }: { label: string; value: string; large?: boolean }) {
    return (
        <div
            className={cn("mt-1 flex items-center justify-between rounded-2xl px-4 py-3.5", large && "flex-col gap-1 py-4 text-center")}
            style={{ background: "var(--tab-accent-soft)" }}
        >
            <span className="text-[13px] font-semibold text-[var(--tab-accent-text-soft)]">{label}</span>
            <span className={cn("text-xl font-extrabold tabular-nums text-[var(--tab-accent-text)]", large && "text-3xl")}>{value}</span>
        </div>
    )
}

/** A pill-shaped sub-tab row — replaces the square shadcn ToggleGroup with the rounded, accent-filled selector the Apps Script tool used for its tab/subtab rows. */
export function SubtabRow<T extends string>({
    options,
    value,
    onChange,
}: {
    options: { value: T; label: string }[]
    value: T
    onChange: (value: T) => void
}) {
    // The prototype keeps one tab pattern per level: the pill row of sub-tabs becomes a select.
    if (features.redesign) {
        return (
            <Select value={value} onValueChange={(next) => onChange(next as T)}>
                <SelectTrigger className="w-full cursor-pointer" aria-label="Choose a tool">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {options.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        )
    }
    return (
        <div className="bg-muted flex items-center gap-1 rounded-full p-1">
            {options.map((opt) => {
                const active = opt.value === value
                return (
                    <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange(opt.value)}
                        aria-pressed={active}
                        className={cn(
                            "flex-1 cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors",
                            active ? "text-[var(--tab-accent-on)]" : "text-muted-foreground hover:text-foreground",
                        )}
                        style={active ? { background: "var(--tab-accent)" } : undefined}
                    >
                        {opt.label}
                    </button>
                )
            })}
        </div>
    )
}
