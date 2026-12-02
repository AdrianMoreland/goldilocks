import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react"

/** The width of an element in px, kept up to date as it resizes (0 until first measured). */
export function useWidth<T extends HTMLElement>() {
    const [width, setWidth] = useState(0)
    const observer = useRef<ResizeObserver | null>(null)
    const ref = useCallback((el: T | null) => {
        observer.current?.disconnect()
        observer.current = null
        if (!el) return
        setWidth(Math.floor(el.getBoundingClientRect().width))
        observer.current = new ResizeObserver(() => setWidth(Math.floor(el.getBoundingClientRect().width)))
        observer.current.observe(el)
    }, [])
    return [ref, width] as const
}

/**
 * Hover tooltip for the hand-drawn charts. It follows the pointer inside the svg's box and flips to the left of the
 * pointer (and is clamped) so it never leaves that box, whatever the card width.
 */
export function useTip() {
    const [tip, setTip] = useState<{ x: number; y: number; w: number; h: number; text: ReactNode } | null>(null)
    const el = useRef<HTMLDivElement>(null)
    const show = (e: React.MouseEvent, text: ReactNode) => {
        const box = (e.currentTarget as SVGElement).ownerSVGElement?.getBoundingClientRect()
        if (!box) return
        setTip({ x: e.clientX - box.left, y: e.clientY - box.top, w: box.width, h: box.height, text })
    }
    useLayoutEffect(() => {
        if (!tip || !el.current) return
        const { offsetWidth: tw, offsetHeight: th } = el.current
        const left = tip.x + 12 + tw > tip.w ? tip.x - 12 - tw : tip.x + 12
        const top = tip.y + 12 + th > tip.h ? tip.y - 12 - th : tip.y + 12
        el.current.style.left = `${Math.max(0, Math.min(left, tip.w - tw))}px`
        el.current.style.top = `${Math.max(0, top)}px`
    }, [tip])
    const node = tip && (
        <div
            ref={el}
            role="tooltip"
            className="bg-background pointer-events-none absolute z-10 max-w-full rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm"
            style={{ left: 0, top: 0 }}
        >
            {tip.text}
        </div>
    )
    return { show, hide: () => setTip(null), node }
}

/**
 * Square size and visible week count for a calendar of `allCols` week columns in `width` px (after `gutter` for the
 * weekday labels): as large as fits up to `max`; below `min` the oldest weeks are dropped instead of overflowing.
 * Until the width is measured it assumes `fallback`.
 */
export function fitGrid(width: number, allCols: number, { gutter = 34, min = 9, max = 24, fallback = 15 } = {}) {
    const avail = Math.max(0, width - gutter)
    if (avail === 0) return { size: fallback, cols: allCols, dropped: 0 }
    const fit = Math.floor(avail / allCols)
    if (fit >= min) return { size: Math.min(max, fit), cols: allCols, dropped: 0 }
    const cols = Math.max(1, Math.floor(avail / min))
    return { size: min, cols, dropped: allCols - cols }
}
