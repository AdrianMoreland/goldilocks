import { CertificateDraftSchema, type CertificateImportResponse, type CertificateLookupResponse, type RecapImportResponse, type RecapLookupResponse } from "@goldilocks/shared-types"

export type CertificateFound = CertificateLookupResponse | CertificateImportResponse
export type RecapFound = RecapLookupResponse | RecapImportResponse

/** The merged result, or why the new document was left out (then `found` is what there was before). */
export interface Merged<T> {
    found: T
    refused: string | null
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const sameCustomer = (aId: number | null, aName: string, bId: number | null, bName: string) => (aId !== null && bId !== null ? aId === bId : sameName(aName, bName))
const notesOf = (found: object): string[] => ("notes" in found ? (found.notes as string[]) : [])

export function mergeRecap(current: RecapFound | null, next: RecapFound): Merged<RecapFound> {
    if (!current) return { found: next, refused: null }
    const refs = [...new Set(next.lots.map((l) => l.invoiceRef))].join(", ")
    if (!sameCustomer(current.customerId, current.customerName, next.customerId, next.customerName)) {
        return { found: current, refused: `${refs} is for ${next.customerName}, not ${current.customerName}.` }
    }
    const have = new Set(current.lots.map((l) => l.invoiceRef))
    const lots = next.lots.filter((l) => !have.has(l.invoiceRef))
    if (lots.length === 0) return { found: current, refused: `${refs} is already added.` }
    const found: RecapFound = {
        ...next,
        ...current,
        customerId: current.customerId ?? next.customerId,
        lots: [...current.lots, ...lots],
        notes: [...new Set([...notesOf(current), ...notesOf(next)])],
    } as RecapFound
    return { found, refused: null }
}

export function mergeCertificate(current: CertificateFound | null, next: CertificateFound): Merged<CertificateFound> {
    if (!current) return { found: next, refused: null }
    const refs = next.draft.invoiceRefs.join(", ")
    if (!sameCustomer(current.draft.customerId, current.customerName, next.draft.customerId, next.customerName)) {
        return { found: current, refused: `${refs} is for ${next.customerName}, not ${current.customerName}.` }
    }
    if (next.draft.invoiceRefs.every((r) => current.draft.invoiceRefs.includes(r))) return { found: current, refused: `${refs} is already added.` }
    const draft = {
        ...current.draft,
        invoiceRefs: [...new Set([...current.draft.invoiceRefs, ...next.draft.invoiceRefs])],
        products: [...current.draft.products, ...next.draft.products],
    }
    if (!CertificateDraftSchema.safeParse(draft).success) return { found: current, refused: `${refs} does not fit on the same statement.` }
    return { found: { ...current, draft, notes: [...new Set([...notesOf(current), ...notesOf(next)])] }, refused: null }
}
