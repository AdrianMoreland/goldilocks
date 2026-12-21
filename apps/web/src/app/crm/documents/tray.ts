import type { DocumentKind } from "@goldilocks/shared-types"

export type Action = "statement" | "recap" | "correct"

/** A document waiting for staff to choose what to make: a PDF that was read, or a number typed in. */
export interface TrayItem {
    ref: string
    /** Absent for a typed number. */
    file?: File
    kind?: DocumentKind
    customerName?: string
    lineCount?: number
    correctable?: boolean
    ticked: boolean
}

/** Numbers typed with commas, spaces or new lines. */
export const refsToItems = (text: string): TrayItem[] => [...new Set(text.split(/[\s,;]+/).filter(Boolean))].map((ref) => ({ ref, ticked: true }))

/** Adds documents; one with a number already there takes its place. */
export function addToTray(tray: TrayItem[], added: TrayItem[]): TrayItem[] {
    return added.reduce<TrayItem[]>((all, item) => (all.some((i) => i.ref === item.ref) ? all.map((i) => (i.ref === item.ref ? item : i)) : [...all, item]), tray)
}

/** Why the ticked documents cannot be used for this, or null when they can. The server checks again. */
export function blockReason(action: Action, tray: TrayItem[]): string | null {
    const ticked = tray.filter((i) => i.ticked)
    if (action === "correct") {
        const [one] = ticked
        if (ticked.length !== 1 || !one) return "Tick exactly one document."
        if (!one.file) return "Add its PDF: the wording is corrected on the file itself."
        return one.correctable ? null : `${one.ref} cannot be corrected here.`
    }
    if (ticked.length === 0) return "Tick at least one document."
    // a typed number has no name yet; the lookup refuses a mix
    const names = new Set(ticked.flatMap((i) => (i.customerName ? [i.customerName.trim().toLowerCase()] : [])))
    if (names.size > 1) return "The ticked documents have different names. Tick one customer only."
    const purchase = ticked.find((i) => i.kind === "PURCHASE_ORDER" || i.kind === "PURCHASE_INVOICE")
    if (action === "recap" && purchase) return `${purchase.ref} is a purchase, not a sale to the customer. Untick it.`
    return null
}

/**
 * Reads the documents one after another and merges them. One that cannot be read or added is reported by name
 * and the rest still go in.
 */
export async function collect<T>(sources: { label: string; read: () => Promise<T> }[], merge: (current: T | null, next: T) => { found: T; refused: string | null }): Promise<{ found: T | null; problems: string[] }> {
    let found: T | null = null
    const problems: string[] = []
    for (const source of sources) {
        try {
            const merged = merge(found, await source.read())
            if (merged.refused) problems.push(`${source.label}: ${merged.refused}`)
            found = merged.found
        } catch (e) {
            problems.push(`${source.label}: ${e instanceof Error ? e.message : "could not be read."}`)
        }
    }
    return { found, problems }
}
