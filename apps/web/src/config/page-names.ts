import { PERMISSION_LABELS, type PermissionKey } from "@goldilocks/shared-types"
import { preview } from "@/config/features"

/** The plainer page names (`preview.v14`). Only what is shown changes: addresses and permission keys stay. */
const PLAIN = {
    SOP: "Help",
    "Knowledge Center": "Help",
    CRM: "Customers",
    Analytics: "Reports",
    Inventory: "Stock",
} as const

export type PageName = keyof typeof PLAIN

/** A page's name as this build shows it. Read while rendering, never once at load. */
export const pageName = (name: PageName): string => (preview.v14 ? PLAIN[name] : name)

/** A permission as the roles screen and a person's sheet show it. The shared source keeps its words for the real app. */
export function permissionLabel(key: PermissionKey): { group: string; label: string } {
    const { group, label } = PERMISSION_LABELS[key]
    if (!preview.v14) return { group, label }
    const renamed: Partial<Record<PermissionKey, string>> = {
        "page.inventory": PLAIN.Inventory,
        "page.analytics": PLAIN.Analytics,
        "page.knowledge": "Help library",
    }
    return { group: group === "Analytics" ? PLAIN.Analytics : group, label: renamed[key] ?? label }
}
