import * as React from "react"
import { Maximize, Minimize } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** The pieces the price board and the customer screen share. */

export function SegButton({ active, onClick, title, children }: { active: boolean; onClick: () => void; title?: string; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            title={title}
            onClick={onClick}
            className={cn(
                "h-10 shrink-0 cursor-pointer rounded-lg px-4 text-sm font-semibold transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
        >
            {children}
        </button>
    )
}

/** Full screen where the browser allows it (most desktop browsers and iPad Safari; not iPhone Safari, so the button hides there). */
export function FullscreenButton() {
    const [on, setOn] = React.useState(() => typeof document !== "undefined" && document.fullscreenElement !== null)
    React.useEffect(() => {
        const onChange = () => setOn(document.fullscreenElement !== null)
        document.addEventListener("fullscreenchange", onChange)
        return () => document.removeEventListener("fullscreenchange", onChange)
    }, [])
    if (typeof document === "undefined" || !document.fullscreenEnabled) return null
    return (
        <Button
            variant="outline"
            size="icon"
            className="size-11 cursor-pointer"
            title={on ? "Leave full screen" : "Full screen"}
            aria-label={on ? "Leave full screen" : "Full screen"}
            onClick={() => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
        >
            {on ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
        </Button>
    )
}

/** The current time, re-read every `ms`: drives the clock and the rotation. */
export function useNow(ms: number): number {
    const [now, setNow] = React.useState(() => Date.now())
    React.useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), ms)
        return () => window.clearInterval(id)
    }, [ms])
    return now
}

/** Keeps the screen on while the board is open, where the browser supports it; asked for again when the tab returns. */
export function useWakeLock() {
    React.useEffect(() => {
        if (!("wakeLock" in navigator)) return
        let lock: WakeLockSentinel | null = null
        let cancelled = false
        const request = () => {
            if (document.visibilityState !== "visible") return
            navigator.wakeLock
                .request("screen")
                .then((l) => {
                    if (cancelled) void l.release()
                    else lock = l
                })
                .catch(() => undefined)
        }
        request()
        document.addEventListener("visibilitychange", request)
        return () => {
            cancelled = true
            document.removeEventListener("visibilitychange", request)
            void lock?.release()
        }
    }, [])
}
