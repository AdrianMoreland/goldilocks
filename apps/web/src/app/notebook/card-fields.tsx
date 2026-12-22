import * as React from "react"
import { Copy } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Plain controls for the card. Native selects and inline confirms on purpose: the floating "Keep on top" window has
 * its own document, where popovers, toasts and `window.confirm` would open in the wrong window.
 */

export const controlClass =
    "border-input bg-background focus-visible:ring-ring h-9 min-w-0 rounded-md border px-2 text-sm outline-none focus-visible:ring-2"

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
    return (
        <label className={cn("flex min-w-0 flex-col gap-1", className)}>
            <span className="text-muted-foreground text-xs font-medium">{label}</span>
            {children}
        </label>
    )
}

export function CopyButton({ value, label }: { value: string; label: string }) {
    const [copied, setCopied] = React.useState(false)
    return (
        <button
            type="button"
            className={cn(controlClass, "inline-flex shrink-0 items-center gap-1 text-xs")}
            title={`Copy ${label}`}
            aria-label={`Copy ${label}`}
            onClick={(e) => {
                // The clipboard of the window the button is in; the main window's refuses without focus.
                const view = e.currentTarget.ownerDocument.defaultView ?? window
                void view.navigator.clipboard.writeText(value).then(() => setCopied(true))
            }}
            onBlur={() => setCopied(false)}
        >
            <Copy className="size-3.5" aria-hidden />
            {copied ? "Copied" : null}
        </button>
    )
}
