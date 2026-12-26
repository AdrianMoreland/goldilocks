import { useMyPermissions } from "@/api/permissions.api"
import { useAuth } from "@/contexts/auth-context"

/** Asks the calculator window (`preview.v04`) to open, from the page header or the Ctrl+K palette. */
export const OPEN_CALCULATOR_EVENT = "goldilocks:open-calculator"

/** The calculators are for those who could reach them on Pricing: the workbook and its page permission. */
export function useMayUseCalculators(): boolean {
    const { capabilities } = useAuth()
    const { can } = useMyPermissions()
    return capabilities.pricingWorkbook && can("page.dashboard")
}
