import type { NotebookCorrections } from "@goldilocks/shared-types"
import { scrapItemSchema, type ScrapItem } from "@/lib/scrap"

/**
 * A note's scrap lines (v05), one per correction key "scrap:<n>": the server only stores corrections, so no table or
 * API change is needed, and a build with the switch off leaves them where they are.
 */

const KEY = /^scrap:(\d+)$/

export function readNoteScrap(corrections: NotebookCorrections): (ScrapItem & { key: string })[] {
    return Object.entries(corrections)
        .flatMap(([key, value]) => {
            const at = KEY.exec(key)
            if (!at || !value) return []
            try {
                const line = scrapItemSchema.safeParse(JSON.parse(value))
                return line.success ? [{ ...line.data, key, at: Number(at[1]) }] : []
            } catch {
                return []
            }
        })
        .sort((a, b) => a.at - b.at)
        .map(({ key, category, weight }) => ({ key, category, weight }))
}

export function addNoteScrap(corrections: NotebookCorrections, lines: ScrapItem[]): NotebookCorrections {
    const next = Math.max(-1, ...Object.keys(corrections).map((key) => Number(KEY.exec(key)?.[1] ?? -1))) + 1
    return {
        ...corrections,
        ...Object.fromEntries(lines.map(({ category, weight }, i) => [`scrap:${next + i}`, JSON.stringify({ category, weight })])),
    }
}
