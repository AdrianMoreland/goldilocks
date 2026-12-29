import { afterEach, describe, expect, it } from "vitest"
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS, PERMISSION_LABELS, type PermissionKey, type PermissionRole } from "@goldilocks/shared-types"
import { preview } from "@/config/features"
import { navGroupsFor } from "./nav"
import { pageName, permissionLabel } from "./page-names"

const held = (role: PermissionRole, extra: PermissionKey[] = []) => {
    const keys = new Set<PermissionKey>([...DEFAULT_ROLE_PERMISSIONS[role], ...extra])
    return (key: PermissionKey) => keys.has(key)
}
const access = (role: PermissionRole, extra: PermissionKey[] = []) => ({
    isAdmin: role === "ADMIN",
    isManager: role === "ADMIN" || role === "MANAGER",
    can: held(role, extra),
    grouped: true,
    capabilities: { pricingWorkbook: true },
})
const menu = (a: ReturnType<typeof access>) => navGroupsFor(a).map((group) => [group.label, group.items.map((item) => item.title)])

const start = { ...preview }
afterEach(() => void Object.assign(preview, start))

describe("menu, preview.v14 off", () => {
    it("keeps the old names and order, whatever else is on", () => {
        Object.assign(preview, { v12: true, v14: false, v15: true, v17: true })
        expect(menu(access("ADMIN"))).toEqual([
            ["Navigation", ["Today", "Pricing", "Analytics", "Order requests", "SOP", "News", "Morning brief", "Assistant"]],
            ["Stock & orders", ["Inventory", "Orders", "CRM"]],
            ["Admin", ["Manage"]],
        ])
        expect(pageName("Knowledge Center")).toBe("Knowledge Center")
        for (const key of PERMISSION_KEYS) expect(permissionLabel(key)).toEqual(PERMISSION_LABELS[key])
    })
})

describe("menu, preview.v14 on", () => {
    it("gives Sales the daily pages, then Help", () => {
        Object.assign(preview, { v14: true })
        expect(menu(access("SALES"))).toEqual([
            ["Pages", ["Pricing", "Order requests", "News"]],
            ["Help", ["Help"]],
        ])
    })

    it("gives a Manager the daily pages, then Help and Manage", () => {
        Object.assign(preview, { v14: true, v15: true, v17: true })
        expect(menu(access("MANAGER"))).toEqual([
            ["Pages", ["Today", "Pricing", "Order requests", "Customers", "Stocktake", "News"]],
            ["Help and manage", ["Help", "Manage"]],
        ])
    })

    it("gives an Admin daily pages, Reports, then Help and Manage, without Assistant once it is on every page", () => {
        Object.assign(preview, { v12: true, v14: true, v15: true, v17: true })
        expect(menu(access("ADMIN"))).toEqual([
            ["Pages", ["Today", "Morning brief", "Pricing", "Order requests", "Orders", "Customers", "Stock", "News", "Reports"]],
            ["Help and manage", ["Help", "Manage"]],
        ])
    })

    it("keeps Assistant while it is not on every page, or its Usage tab has no other way in", () => {
        const urls = (a: ReturnType<typeof access>) => navGroupsFor(a).flatMap((group) => group.items.map((item) => item.url))
        Object.assign(preview, { v14: true, v15: true, v12: false })
        expect(urls(access("ADMIN"))).toContain("/assistant")
        Object.assign(preview, { v12: true, v15: false })
        expect(urls(access("ADMIN"))).toContain("/assistant")
        Object.assign(preview, { v15: true })
        expect(urls(access("SALES", ["page.assistant"]))).not.toContain("/assistant")
        expect(urls(access("SALES", ["page.assistant", "assistant.usage"]))).toContain("/assistant")
    })

    it("still finds a page by its old name, at the same address", () => {
        Object.assign(preview, { v14: true })
        const items = navGroupsFor(access("ADMIN")).flatMap((group) => group.items)
        for (const [url, old] of [["/knowledge", "SOP"], ["/crm", "CRM"], ["/analytics", "Analytics"], ["/inventory", "Inventory"]]) {
            expect(items.find((item) => item.url === url)?.keywords).toContain(old)
        }
    })

    it("renames the permission labels and leaves the keys", () => {
        Object.assign(preview, { v14: true })
        expect(permissionLabel("page.knowledge").label).toBe("Help library")
        expect(permissionLabel("page.analytics").label).toBe("Reports")
        expect(permissionLabel("page.inventory").label).toBe("Stock")
        expect(permissionLabel("analytics.stock")).toEqual({ group: "Reports", label: "Stock" })
    })
})
