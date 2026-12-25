import { preview } from "@/config/features"

/** Hangs from the top edge of every page on the test site, so nobody mistakes it for a practice copy. Never blocks a click. */
export function TestSiteLabel() {
    if (!preview.v00) return null
    return (
        <div
            role="note"
            className="pointer-events-none fixed top-0 left-1/2 z-[100] -translate-x-1/2 rounded-b-md bg-amber-300 px-2 py-0.5 text-[11px] leading-none font-semibold whitespace-nowrap text-black print:hidden"
        >
            Test site · real data
        </div>
    )
}
