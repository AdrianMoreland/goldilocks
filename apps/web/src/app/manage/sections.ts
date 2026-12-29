import { Settings2 } from "lucide-react"
import type { Capabilities, PermissionKey } from "@goldilocks/shared-types"
import { features } from "@/config/features"

export const MANAGE_GROUPS = ["Team", "Pricing and rules", "Tools", "Developer"] as const

export interface ManageSection {
    id: string
    label: string
    group: (typeof MANAGE_GROUPS)[number]
}

export interface ManageAccess {
    isAdmin: boolean
    /** A manager or an admin, as `useAuth().isManager`. */
    isManager: boolean
    can: (key: PermissionKey) => boolean
    capabilities: Pick<Capabilities, "pricingWorkbook" | "assistant">
}

type Guarded = ManageSection & { allowed: (access: ManageAccess) => boolean }

const admin = (a: ManageAccess) => a.isAdmin
/** The percentages are read by the pricing workbook's own permission; only an admin changes them. */
const modes = (a: ManageAccess) => a.isManager && a.capabilities.pricingWorkbook && a.can("page.dashboard")

/**
 * Every section of /manage with its own guard: the same rule as the screen had where it came from, so nobody gains
 * access because a screen moved. The API enforces each call on its own.
 */
const SECTIONS: Guarded[] = [
    { id: "people", label: "People", group: "Team", allowed: (a) => a.isAdmin && features.redesign },
    { id: "roles", label: "Roles & permissions", group: "Team", allowed: admin },
    { id: "activity", label: "Activity", group: "Team", allowed: admin },
    { id: "modes", label: "Market modes and percentages", group: "Pricing and rules", allowed: modes },
    { id: "products", label: "Product admin", group: "Pricing and rules", allowed: admin },
    { id: "shop", label: "Shop text", group: "Pricing and rules", allowed: admin },
    { id: "rules", label: "Rules", group: "Pricing and rules", allowed: (a) => a.can("page.rules") },
    { id: "import", label: "Import", group: "Tools", allowed: (a) => a.can("page.import") },
    { id: "tradesheets", label: "Trade sheets", group: "Tools", allowed: (a) => a.can("page.tradesheets") },
    { id: "assistant", label: "Assistant usage and unanswered questions", group: "Tools", allowed: (a) => a.isAdmin && a.capabilities.assistant },
    { id: "overview", label: "Overview", group: "Developer", allowed: admin },
    { id: "health", label: "Health", group: "Developer", allowed: admin },
    { id: "ops", label: "Ops", group: "Developer", allowed: admin },
    { id: "logs", label: "Logs", group: "Developer", allowed: admin },
    { id: "api", label: "API tester", group: "Developer", allowed: admin },
    { id: "database", label: "Database", group: "Developer", allowed: admin },
    { id: "project", label: "Project", group: "Developer", allowed: admin },
]

export function manageSectionsFor(access: ManageAccess): ManageSection[] {
    return SECTIONS.filter((section) => section.allowed(access))
}

/** Where each tab of the old admin console now lives; an unknown or missing tab is the Overview, as it was. */
export function adminTabSection(tab: string | null): string {
    const moved = ["overview", "health", "activity", "ops", "logs", "api", "database", "shop", "people", "roles"]
    return tab && moved.includes(tab) ? tab : "overview"
}

/** The menu entries Manage takes in: with it on, they are sections rather than pages of their own. */
const REPLACED = ["/rules", "/admin", "/project"]

const item = {
    title: "Manage",
    url: "/manage",
    icon: Settings2,
    keywords: ["admin", "people", "users", "roles", "activity", "rules", "market mode", "percentages", "products", "import", "trade sheets", "logs", "errors", "health", "database", "project", "roadmap", "assistant usage", "unanswered questions"],
}

/** The navigation with one Manage entry, offered to anyone who has at least one section. */
export function withManageNav<Item extends { url: string }>(
    groups: { label: string; items: Item[] }[],
    { isAdmin, isManager = isAdmin, can, capabilities }: Omit<ManageAccess, "isManager" | "capabilities"> & { isManager?: boolean; capabilities: Pick<Capabilities, "pricingWorkbook"> },
): { label: string; items: (Item | typeof item)[] }[] {
    const rest: { label: string; items: (Item | typeof item)[] }[] = groups
        .map((group) => ({ ...group, items: group.items.filter((entry) => !REPLACED.includes(entry.url)) }))
        .filter((group) => group.items.length > 0)
    // The assistant capability is not part of navigation access, and its section is an admin's anyway.
    const sections = manageSectionsFor({ isAdmin, isManager, can, capabilities: { assistant: false, ...capabilities } })
    if (sections.length === 0) return rest
    const label = isAdmin ? "Admin" : "Manager"
    if (!rest.some((group) => group.label === label)) return [...rest, { label, items: [item] }]
    return rest.map((group) => (group.label === label ? { ...group, items: [...group.items, item] } : group))
}
