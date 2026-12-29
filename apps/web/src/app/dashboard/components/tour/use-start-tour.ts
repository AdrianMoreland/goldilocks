import { useNavigate } from "react-router-dom"
import { useMyPermissions } from "@/api/permissions.api"
import { preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { START_TOUR_STATE } from "./tour-steps"

/** "Show me around" for a person who can open Pricing; nothing for anyone else, or with `preview.v19` off. */
export function useStartTour(): (() => void) | undefined {
    const { capabilities } = useAuth()
    const { can } = useMyPermissions()
    const navigate = useNavigate()
    if (!preview.v19 || !capabilities.pricingWorkbook || !can("page.dashboard")) return undefined
    return () => void navigate("/dashboard", { state: START_TOUR_STATE })
}
