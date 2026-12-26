import { useState } from "react"
import { Activity } from "lucide-react"
import { preview } from "@/config/features"
import { cn } from "@/lib/utils"
import { usePricingSettings } from "../context/pricing-settings-context"
import { usePricingTools } from "../context/pricing-tools-context"
import { MarketModeButton } from "./market-mode-button"

/**
 * Full-width strip at the very top of the dashboard whenever Weekend,
 * Volatile or Metal Shortage is switched on (company-wide, by a manager or
 * admin, so every user sees the same one). Those modes change every
 * quoted premium and discount, so they can't live only inside the Settings
 * tab where a clerk quoting a customer would never look. Renders nothing in
 * STANDARD mode — no strip means no adjustment is active.
 *
 * Behind `preview.v03` there is also a button under the strip that always
 * shows the state, and "Change" opens its popup instead of the Settings tab.
 */
export function MarketModeBanner() {
    const { modes, activeStatusLabel, canChangeModes, modeChangedBy, adjustmentsUnavailable } = usePricingSettings()
    const { setActiveTab, openTools } = usePricingTools()
    const [open, setOpen] = useState(false)

    const strip = Object.values(modes).some(Boolean) && (
        <div
            role="status"
            className="flex shrink-0 items-center justify-center gap-2 bg-foreground px-4 py-1.5 text-sm font-semibold text-background"
        >
            <Activity className="size-4 shrink-0" aria-hidden />
            <span className="tracking-wide" title={modeChangedBy ? `Set by ${modeChangedBy}` : undefined}>{activeStatusLabel} MODE ON</span>
            <span className="hidden font-normal opacity-80 sm:inline">- Trade quotes use adjusted premiums/discounts; the price grid shows standard prices.</span>
            {adjustmentsUnavailable && <span className="font-normal">Shared percentages not loaded: standard ones in use.</span>}
            {canChangeModes && (
            <button
                type="button"
                className={cn("ml-1 cursor-pointer rounded underline underline-offset-2 hover:opacity-80", preview.v03 && "phone:min-h-[44px] phone:min-w-[44px]")}
                onClick={() => {
                    if (preview.v03) {
                        setOpen(true)
                        return
                    }
                    setActiveTab("settings")
                    openTools()
                }}
            >
                Change
            </button>
            )}
        </div>
    )

    if (!preview.v03) return strip || null

    return (
        <>
            {strip}
            <MarketModeButton open={open} onOpenChange={setOpen} />
        </>
    )
}
