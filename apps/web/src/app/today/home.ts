import { homePathFor } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useUserPreference } from "@/hooks/use-user-preference.hook"

/** The Settings choice to open on Today, kept per person on this browser. Off until someone turns it on. */
export const useTodayFirst = () => useUserPreference("today-first", false)

/** Where "/" goes. UK branches have no Today: their home stays the SOP library. */
export function useHomePath() {
    const { capabilities } = useAuth()
    const [todayFirst] = useTodayFirst()
    return preview.v17 && todayFirst && capabilities.pricingWorkbook ? "/today" : homePathFor(capabilities)
}
