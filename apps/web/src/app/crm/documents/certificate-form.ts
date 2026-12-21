import { CertificateReadySchema, type CertificateDraft } from "@goldilocks/shared-types"

type Product = CertificateDraft["products"][number]

/** A positive number from what was typed ("999.9" or "999,9"); null when empty, not a number, or not above zero. */
export function parseNumber(text: string): number | null {
    const n = Number(text.trim().replace(",", "."))
    return text.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null
}

/** A copy of the draft with one product changed. */
export function setProduct(draft: CertificateDraft, index: number, patch: Partial<Product>): CertificateDraft {
    return { ...draft, products: draft.products.map((p, i) => (i === index ? { ...p, ...patch } : p)) }
}

/** What still needs doing before the PDF can be made, in plain words. Empty means ready. */
export function readinessIssues(draft: CertificateDraft): string[] {
    const issues: string[] = []
    if (draft.customerId === null && !(draft.customerName ?? "").trim()) issues.push("Enter the customer's name.")
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.verificationDate)) issues.push("Enter the verification date.")
    if (!draft.representative.trim()) issues.push("Enter the authorised representative's name.")
    for (const p of draft.products) {
        if (p.unitWeight === null) issues.push(`${p.name}: enter the weight of one piece.`)
        if (p.purityPermille === null) issues.push(`${p.name}: enter the purity.`)
        else if (p.purityPermille > 1000) issues.push(`${p.name}: purity is parts per thousand, so it cannot be more than 1000.`)
        if (!p.mint.trim()) issues.push(`${p.name}: enter the mint or refiner.`)
    }
    // Anything the checks above did not name (a quantity, a length) still has to pass the server's own rules.
    if (issues.length === 0 && !CertificateReadySchema.safeParse(draft).success) issues.push("Check the quantities and names.")
    return issues
}
