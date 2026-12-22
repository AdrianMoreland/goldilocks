import { MAX_RECAP_ROWS, RecapReadySchema, parseSpotInput, recapRowCount, type RecapLotCandidate, type RecapReady } from "@goldilocks/shared-types"

/** What the review needs from a lookup or an import: who the customer is and the currency. */
export interface RecapFound {
    customerId: number | null
    customerName: string
    currency: string
}

/** A plain decimal as the server expects it ("1.5", not "1,5" or "abc"). */
const DECIMAL = /^\d+(\.\d{1,6})?$/

/** A copy of the lots with one approved or excluded. */
export function toggleLot(lots: RecapLotCandidate[], key: string): RecapLotCandidate[] {
    return lots.map((l) => (l.key === key ? { ...l, included: !l.included } : l))
}

/** A copy with one lot's values changed; a lot that becomes complete is approved. */
export function setLot(lots: RecapLotCandidate[], key: string, patch: Partial<Pick<RecapLotCandidate, "fineOz" | "cost">>): RecapLotCandidate[] {
    return lots.map((l) => {
        if (l.key !== key) return l
        const next = { ...l, ...patch }
        const complete = next.fineOz !== null && DECIMAL.test(next.fineOz) && next.cost !== null && DECIMAL.test(next.cost)
        return { ...next, included: patch.fineOz !== undefined || patch.cost !== undefined ? complete || l.included : next.included }
    })
}

/** A serial under its refiner's name ("JBR: E1001"), left alone when it already carries one. */
export function withRefiner(serial: string, refiner: string): string {
    const s = serial.trim()
    const r = refiner.trim().replace(/[:\s-]+$/, "")
    if (!r || /^[A-Za-z][A-Za-z .&-]*:/.test(s)) return s
    return s ? `${r}: ${s}` : r
}

/** A copy with one bar's serial changed. */
export function setSerial(lots: RecapLotCandidate[], key: string, index: number, value: string): RecapLotCandidate[] {
    return lots.map((l) => (l.key === key ? { ...l, serials: Array.from({ length: recapRowCount(l) }, (_, i) => (i === index ? value : (l.serials[i] ?? ""))) } : l))
}

/** A copy with the refiner put on every bar of a purchase that has none yet. */
export function setRefiner(lots: RecapLotCandidate[], key: string, refiner: string): RecapLotCandidate[] {
    return lots.map((l) => (l.key === key ? { ...l, serials: Array.from({ length: recapRowCount(l) }, (_, i) => withRefiner(l.serials[i] ?? "", refiner)) } : l))
}

/** A copy with one purchase's product name changed. */
export function setName(lots: RecapLotCandidate[], key: string, name: string): RecapLotCandidate[] {
    return lots.map((l) => (l.key === key ? { ...l, name } : l))
}

/** What still needs doing before the recap can be made, in plain words. Empty means ready. */
export function recapIssues(lots: RecapLotCandidate[], spot: string, typedName: string | null = null): string[] {
    const issues: string[] = []
    if (typedName !== null && typedName.trim() === "") issues.push("Enter the customer name.")
    const approved = lots.filter((l) => l.included)
    if (parseSpotInput(spot) === null) issues.push("Enter today's spot price.")
    if (approved.length === 0) issues.push("Approve at least one purchase.")
    if (approved.reduce((n, l) => n + recapRowCount(l), 0) > MAX_RECAP_ROWS) issues.push(`A recap holds up to ${MAX_RECAP_ROWS} bars or items: untick some.`)
    for (const l of approved) {
        if (!l.name.trim()) issues.push(`${l.invoiceRef}: enter the product name.`)
        if (l.fineOz === null || !DECIMAL.test(l.fineOz)) issues.push(`${l.name}: enter the fine ounces.`)
        if (l.cost === null || !DECIMAL.test(l.cost)) issues.push(`${l.name}: enter the cost.`)
    }
    return issues
}

/** The request body for the PDF, or null while anything is missing. */
export function buildRecapReady(found: RecapFound, lots: RecapLotCandidate[], spot: string, date: string, typedName?: string): RecapReady | null {
    const name = found.customerId === null ? (typedName ?? found.customerName) : null
    if (recapIssues(lots, spot, name).length > 0) return null
    const approved = lots.filter((l) => l.included)
    const ready = {
        kind: "RECAP" as const,
        customerId: found.customerId,
        ...(name !== null ? { customerName: name.trim() } : {}),
        invoiceRefs: [...new Set(approved.map((l) => l.invoiceRef))],
        currency: found.currency,
        spot,
        date,
        lots: approved.map((l) => ({ invoiceRef: l.invoiceRef, name: l.name, metal: l.metal, fineOz: l.fineOz as string, cost: l.cost as string, qty: l.qty > 0 ? l.qty : undefined, serials: l.serials })),
    }
    const parsed = RecapReadySchema.safeParse(ready)
    return parsed.success ? parsed.data : null
}

export type Metal = RecapLotCandidate["metal"]
export type Spots = Partial<Record<Metal, string>>

/** The metals with something approved, gold first: each gets its own recap. */
export function approvedMetals(lots: RecapLotCandidate[]): Metal[] {
    return (["GOLD", "SILVER"] as const).filter((m) => lots.some((l) => l.included && l.metal === m))
}

/** One request body per approved metal, each at that metal's spot; `drafts` is null while anything is missing. */
export function recapDrafts(found: RecapFound, lots: RecapLotCandidate[], spots: Spots, date: string, typedName?: string): { issues: string[]; drafts: RecapReady[] | null } {
    const name = found.customerId === null ? (typedName ?? found.customerName) : null
    const metals = approvedMetals(lots)
    if (metals.length === 0) return { issues: recapIssues(lots, "1", name), drafts: null }
    const ofMetal = (m: Metal) => lots.filter((l) => l.metal === m)
    const issues = metals.flatMap((m) =>
        recapIssues(ofMetal(m), spots[m] ?? "", name).map((t) =>
            metals.length > 1 && t === "Enter today's spot price." ? `Enter today's ${m.toLowerCase()} spot price.` : t,
        ),
    )
    const drafts = metals.map((m) => buildRecapReady(found, ofMetal(m), spots[m] ?? "", date, typedName))
    const ready = drafts.filter((d): d is RecapReady => d !== null)
    return { issues: [...new Set(issues)], drafts: issues.length === 0 && ready.length === metals.length ? ready : null }
}
