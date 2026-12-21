import { RecapReadySchema, parseSpotInput, type RecapLookupResponse, type RecapLotCandidate, type RecapReady } from "@goldilocks/shared-types"

const MAX_LOTS = 12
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

/** What still needs doing before the recap can be made, in plain words. Empty means ready. */
export function recapIssues(lots: RecapLotCandidate[], spot: string): string[] {
    const issues: string[] = []
    const approved = lots.filter((l) => l.included)
    if (parseSpotInput(spot) === null) issues.push("Enter today's spot price.")
    if (approved.length === 0) issues.push("Approve at least one purchase.")
    if (approved.length > MAX_LOTS) issues.push(`A recap holds up to ${MAX_LOTS} purchases: untick some.`)
    for (const l of approved) {
        if (l.fineOz === null || !DECIMAL.test(l.fineOz)) issues.push(`${l.name}: enter the fine ounces.`)
        if (l.cost === null || !DECIMAL.test(l.cost)) issues.push(`${l.name}: enter the cost.`)
    }
    return issues
}

/** The request body for the PDF, or null while anything is missing. */
export function buildRecapReady(found: RecapLookupResponse, lots: RecapLotCandidate[], spot: string, date: string): RecapReady | null {
    if (recapIssues(lots, spot).length > 0) return null
    const approved = lots.filter((l) => l.included)
    const ready = {
        kind: "RECAP" as const,
        customerId: found.customerId,
        invoiceRefs: [...new Set(approved.map((l) => l.invoiceRef))],
        currency: found.currency,
        spot,
        date,
        lots: approved.map((l) => ({ invoiceRef: l.invoiceRef, name: l.name, metal: l.metal, fineOz: l.fineOz as string, cost: l.cost as string })),
    }
    const parsed = RecapReadySchema.safeParse(ready)
    return parsed.success ? parsed.data : null
}
