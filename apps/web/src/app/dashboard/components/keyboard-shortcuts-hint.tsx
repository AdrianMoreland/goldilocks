import { Keyboard } from "lucide-react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { shortcutRows } from "./keyboard-shortcuts"

/**
 * Bottom-corner shortcut hint. Sits at rest as a clearly visible, hover-able
 * keyboard badge — big enough to notice without competing with the pricing
 * data — and lists every shortcut on hover or keyboard focus.
 */
export function KeyboardShortcutsHint({ isAdmin, notebook = false }: { isAdmin: boolean; notebook?: boolean }) {
    const rows = shortcutRows(isAdmin, notebook)

    return (
        <div className="pointer-events-none fixed bottom-3 right-3 z-40">
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        type="button"
                        aria-label="Keyboard shortcuts"
                        className="pointer-events-auto flex size-10 cursor-help items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm transition-colors hover:text-foreground focus-visible:text-foreground"
                    >
                        <Keyboard className="size-5" />
                    </button>
                </TooltipTrigger>
                <TooltipContent side="top" align="end">
                    <p className="mb-1.5 text-xs font-semibold">Keyboard shortcuts</p>
                    <ul className="space-y-1.5">
                        {rows.map((row) => (
                            <li key={row.keys} className="flex items-center gap-2 text-xs">
                                <kbd className="rounded border border-primary-foreground/30 bg-primary-foreground/10 px-1.5 py-0.5 font-mono text-[11px]">
                                    {row.keys}
                                </kbd>
                                <span>{row.label}</span>
                            </li>
                        ))}
                    </ul>
                </TooltipContent>
            </Tooltip>
        </div>
    )
}
