import { renderQuoteText, type CompanyQuoteTemplate } from "@goldilocks/shared-types"

/** The company wording and sign-off from Settings, placeholders filled. Shared by both "message customer" screens. */
export function quoteWording(template: CompanyQuoteTemplate | undefined, firstName: string | null | undefined, spotAt: number | string | Date, signOff: string) {
    const fill = (t: string | null | undefined) =>
        t ? renderQuoteText(t, { name: firstName ?? "", spot_time: new Date(spotAt).toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" }) }) : null
    return { opening: fill(template?.opening), closingNote: fill(template?.closingNote), signOff }
}

/** One clipboard write: the email also carries its formatted table. */
export async function writeMessageToClipboard(text: string, html: string | undefined) {
    if (html && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
            new ClipboardItem({
                "text/plain": new Blob([text], { type: "text/plain" }),
                "text/html": new Blob([html], { type: "text/html" }),
            }),
        ])
    } else {
        await navigator.clipboard.writeText(text)
    }
}
