import { type ActivityArea, type ActivityEvent, activityAreaOf } from '@goldilocks/shared-types'
import { API_URL } from '@/api/base'
import { authorizedFetch } from '@/lib/session'

/**
 * Staff activity, browser side: page views, actions only the browser sees (copying prices) and active time,
 * queued here and sent in batches to POST /activity by <ActivityTracker />. Never what someone typed.
 */

const queue: ActivityEvent[] = []
let currentArea: ActivityArea = 'other'
let activeSeconds = 0
let lastInput = 0

/** Counts as active: the tab is visible and the person touched it in the last two minutes. */
export const IDLE_AFTER_MS = 2 * 60_000

export function trackView(path: string): void {
    currentArea = activityAreaOf(path)
    queue.push({ kind: 'view', area: currentArea, at: new Date().toISOString() })
}

/** An action the server cannot see (e.g. "price.copy"). `detail` is a short label, never customer data. */
export function trackAction(action: string, detail?: string): void {
    queue.push({ kind: 'action', area: currentArea, action, detail: detail?.slice(0, 120), at: new Date().toISOString() })
}

export function noteInput(now = Date.now()): void {
    lastInput = now
}

/** Called once a second-ish by the tracker: adds the elapsed seconds when the person is active. */
export function tick(seconds: number, now = Date.now(), visible = document.visibilityState === 'visible'): void {
    if (visible && now - lastInput < IDLE_AFTER_MS) activeSeconds += seconds
}

/** Takes what is waiting (at most 50 events) and empties the queue. */
export function takeBatch(): { events: ActivityEvent[]; activeSeconds: number } | null {
    if (!queue.length && activeSeconds < 1) return null
    const events = queue.splice(0, 50)
    const seconds = Math.min(600, Math.round(activeSeconds))
    activeSeconds = 0
    return { events, activeSeconds: seconds }
}

export async function flush(keepalive = false): Promise<void> {
    const batch = takeBatch()
    if (!batch) return
    try {
        await authorizedFetch(`${API_URL}/activity`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(batch),
            keepalive,
        })
    } catch {
        // Tracking is best effort: a lost batch never bothers the person.
    }
}

/** Test helper. */
export function resetActivityQueue(): void {
    queue.length = 0
    activeSeconds = 0
    lastInput = 0
    currentArea = 'other'
}
