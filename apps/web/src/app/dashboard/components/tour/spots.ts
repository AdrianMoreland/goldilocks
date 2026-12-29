import type { TourMarker, TourStep } from "./tour-steps"

export interface Spot {
    top: number
    left: number
    width: number
    height: number
}

/** On screen for real: it has a size, part of it is in the window, and it is not in a closed panel. */
function visibleRect(el: Element): DOMRect | null {
    if (el.closest("[inert]")) return null
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= window.innerHeight || rect.left >= window.innerWidth) return null
    return rect
}

const marked = (marker: TourMarker) => Array.from(document.querySelectorAll(`[data-tour="${marker}"]`))

/** The first marker of a target that the page has at all, on screen or further down. */
export function targetElement(markers: readonly TourMarker[]): Element | null {
    for (const marker of markers) {
        const el = marked(marker).find((found) => !found.closest("[inert]") && found.getBoundingClientRect().width > 0)
        if (el) return el
    }
    return null
}

/** One box per target of the step: round everything on screen that carries the marker (the two price headings, say). */
export function spotsFor(step: TourStep): Spot[] {
    return step.targets.flatMap((markers) => {
        for (const marker of markers) {
            const rects = marked(marker).map(visibleRect).filter((rect) => rect !== null)
            // Rows repeat a marker: the first one is enough, but the price headings belong together.
            const wanted = marker === "prices" ? rects : rects.slice(0, 1)
            if (wanted.length === 0) continue
            const top = Math.max(0, Math.min(...wanted.map((r) => r.top)))
            const left = Math.max(0, Math.min(...wanted.map((r) => r.left)))
            const bottom = Math.min(window.innerHeight, Math.max(...wanted.map((r) => r.bottom)))
            const right = Math.min(window.innerWidth, Math.max(...wanted.map((r) => r.right)))
            return [{ top, left, width: right - left, height: bottom - top }]
        }
        return []
    })
}

/** Where the box of words goes: under the outline, else over it, else at the end of the screen further from it. */
export function placeBox(spot: Spot | undefined, box: { width: number; height: number }): { top: number; left: number } {
    const gap = 12
    const maxLeft = Math.max(gap, window.innerWidth - box.width - gap)
    if (!spot) return { top: Math.max(gap, (window.innerHeight - box.height) / 2), left: maxLeft / 2 }
    const left = Math.min(maxLeft, Math.max(gap, spot.left + spot.width / 2 - box.width / 2))
    const below = spot.top + spot.height + gap
    if (below + box.height + gap <= window.innerHeight) return { top: below, left }
    const above = spot.top - box.height - gap
    if (above >= gap) return { top: above, left }
    const lower = spot.top + spot.height / 2 < window.innerHeight / 2
    return { top: lower ? Math.max(gap, window.innerHeight - box.height - gap) : gap, left }
}
