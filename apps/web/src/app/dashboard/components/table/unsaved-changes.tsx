import * as React from "react"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"

/**
 * Stops a dialog with unsaved changes from closing by accident (Cancel, Escape, a click outside, the X),
 * and has the browser ask before the tab is reloaded or closed.
 */
export function useDiscardGuard(dirty: boolean, onOpenChange: (open: boolean) => void) {
    const [asked, setAsked] = React.useState(false)

    React.useEffect(() => {
        if (!dirty) return
        const warn = (event: BeforeUnloadEvent) => event.preventDefault()
        window.addEventListener("beforeunload", warn)
        return () => window.removeEventListener("beforeunload", warn)
    }, [dirty])

    const discard = () => {
        setAsked(false)
        onOpenChange(false)
    }

    return {
        // Undoing the edits by hand takes the question away with them.
        asking: asked && dirty,
        keep: () => setAsked(false),
        discard,
        /** A second close attempt while asking (Escape again) goes back to editing, never discards. */
        onOpenChange: (open: boolean) => {
            if (open) onOpenChange(true)
            else if (!dirty) discard()
            else setAsked((value) => !value)
        },
    }
}

export function DiscardPrompt({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
    return (
        <DialogFooter className="items-center">
            <p role="alert" className="text-sm font-medium sm:mr-auto">Unsaved changes.</p>
            <Button type="button" variant="outline" className="cursor-pointer" autoFocus onClick={onKeep}>
                Keep editing
            </Button>
            <Button type="button" variant="destructive" className="cursor-pointer" onClick={onDiscard}>
                Discard changes
            </Button>
        </DialogFooter>
    )
}
