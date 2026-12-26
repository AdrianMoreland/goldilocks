import { PricingSettingsProvider } from "@/app/dashboard/context/pricing-settings-context"
import { SettingsTab } from "@/app/dashboard/components/pricing-tools/settings-tab"

/** The pricing panel's settings, on a page: the same controls with the same rules for who may change what. */
export default function ModesSection() {
    return (
        <PricingSettingsProvider>
            {/* Product admin has its own section, so the panel's admin buttons are left out here. */}
            <div className="max-w-xl lg:px-2">
                <SettingsTab adminBlock={false} personal={false} />
            </div>
        </PricingSettingsProvider>
    )
}
