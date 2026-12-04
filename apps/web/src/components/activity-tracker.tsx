import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import { useAuth } from "@/contexts/auth-context"
import { flush, noteInput, tick, trackView } from "@/lib/activity"

const TICK_MS = 5_000
const FLUSH_MS = 30_000

/** Records page views and active time for the signed-in person and sends them every 30 s and when the tab is hidden. */
export function ActivityTracker() {
    const { isAuthenticated } = useAuth()
    const { pathname } = useLocation()

    useEffect(() => {
        if (isAuthenticated && !pathname.startsWith("/auth")) trackView(pathname)
    }, [isAuthenticated, pathname])

    useEffect(() => {
        if (!isAuthenticated) return
        noteInput()
        const onInput = () => noteInput()
        const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const
        events.forEach((e) => window.addEventListener(e, onInput, { passive: true, capture: true }))
        const ticker = window.setInterval(() => tick(TICK_MS / 1000), TICK_MS)
        const sender = window.setInterval(() => void flush(), FLUSH_MS)
        const onHide = () => document.visibilityState === "hidden" && void flush(true)
        document.addEventListener("visibilitychange", onHide)
        return () => {
            events.forEach((e) => window.removeEventListener(e, onInput, { capture: true }))
            window.clearInterval(ticker)
            window.clearInterval(sender)
            document.removeEventListener("visibilitychange", onHide)
            void flush(true)
        }
    }, [isAuthenticated])

    return null
}
