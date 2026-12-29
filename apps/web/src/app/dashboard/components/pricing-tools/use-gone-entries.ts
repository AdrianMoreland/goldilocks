import { manageSectionsFor } from "@/app/manage/sections"
import { useMyPermissions } from "@/api/permissions.api"
import { features, preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useMayUseCalculators } from "@/lib/calculator-window"

/**
 * Which of the panel's old entries v10 takes away. Each goes only when what it holds has a new home that is switched on
 * and that this person can open; otherwise it stays as it was.
 *
 * - Calculators tab: the calculator window (v04).
 * - Cog: the market mode button (v03) and Manage (v15). It stays for anyone who cannot open Manage's modes section
 *   (Sales read the percentages only here), and while it holds the Notebook place setting (v13), which is nowhere else.
 */
export function useGoneEntries(): { calculators: boolean; settings: boolean } {
    const { isAdmin, isManager, capabilities } = useAuth()
    const { can } = useMyPermissions()
    const mayCalculate = useMayUseCalculators()

    const calculators = preview.v10 && preview.v04 && features.commandPalette && mayCalculate
    const settings =
        preview.v10 &&
        preview.v03 &&
        preview.v15 &&
        manageSectionsFor({ isAdmin, isManager, can, capabilities }).some((section) => section.id === "modes") &&
        !(preview.v13 && can("page.notebook"))

    return { calculators, settings }
}
