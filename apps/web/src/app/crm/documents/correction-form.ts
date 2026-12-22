import type { CorrectionEdit } from "@goldilocks/shared-types"

export interface LineDraft {
    productName: string
    serial: string
    comment: string
}

/** The edits that turn the stored lines into the typed ones. Only wording can be edited; there is no amount here. */
export function buildCorrectionEdits(original: LineDraft[], draft: LineDraft[]): CorrectionEdit[] {
    const edits: CorrectionEdit[] = []
    original.forEach((before, lineIndex) => {
        const after = draft[lineIndex]
        if (!after) return
        const name = after.productName.trim()
        if (name !== before.productName.trim() && name !== "") {
            edits.push({ kind: "REPLACE_TEXT", role: "PRODUCT_NAME", lineIndex, oldText: before.productName, newText: name })
        }
        const serial = after.serial.trim()
        if (serial !== before.serial.trim() && serial !== "") {
            edits.push(before.serial === "" ? { kind: "ADD_SERIAL", lineIndex, text: serial } : { kind: "REPLACE_TEXT", role: "SERIAL", lineIndex, oldText: before.serial, newText: serial })
        }
        const comment = after.comment.trim()
        if (comment !== before.comment.trim() && comment !== "") {
            edits.push(
                before.comment === ""
                    ? { kind: "ADD_LINE_COMMENT", lineIndex, text: comment }
                    : { kind: "REPLACE_TEXT", role: "LINE_COMMENT", lineIndex, oldText: before.comment, newText: comment },
            )
        }
    })
    return edits
}

/** What still stops the correction from being made. Empty means ready. */
export function correctionIssues(reason: string, edits: CorrectionEdit[]): string[] {
    const issues: string[] = []
    if (edits.length === 0) issues.push("Change at least one line.")
    if (edits.length > 20) issues.push("At most 20 changes at a time.")
    if (edits.length <= 20 && reason.trim().length < 5) issues.push("Say why the invoice is being corrected.")
    return issues
}
