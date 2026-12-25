import { describe, expect, it } from "vitest"
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS, type PermissionKey, type PermissionRole } from "@goldilocks/shared-types"
import { navGroupsFor } from "./nav"

const withWorkbook = { pricingWorkbook: true }
const withoutWorkbook = { pricingWorkbook: false }

/** What a person of this role holds out of the box, plus any page an admin switched on for them. */
function holding(role: PermissionRole, extra: PermissionKey[] = []) {
  const held = new Set<PermissionKey>([...DEFAULT_ROLE_PERMISSIONS[role], ...extra])
  return (key: PermissionKey) => held.has(key)
}
const adminCan = holding("ADMIN")

function urls(access: Parameters<typeof navGroupsFor>[0]): string[] {
  return navGroupsFor(access).flatMap((group) => group.items.map((item) => item.url))
}

describe("navGroupsFor", () => {
  it("gives an admin the Stock & orders group and a separate Admin group when asked", () => {
    const groups = navGroupsFor({ isAdmin: true, can: adminCan, grouped: true, capabilities: withWorkbook })
    expect(groups.map((group) => group.label)).toEqual(["Navigation", "Stock & orders", "Admin"])
    expect(groups[0].items.map((item) => item.url)).toEqual(["/dashboard", "/analytics", "/order-requests", "/knowledge", "/news", "/morning-brief", "/assistant", "/rules"])
    expect(groups[1].items.map((item) => item.url)).toEqual(["/inventory", "/orders", "/crm"])
    expect(groups[2].items.map((item) => item.url)).toEqual(["/admin", "/project"])
  })

  it("offers a plain user the workbook and the Knowledge Center only", () => {
    expect(urls({ isAdmin: false, can: holding("SALES"), capabilities: withWorkbook })).toEqual(["/dashboard", "/order-requests", "/knowledge", "/news"])
  })

  it("hides the workbook from a branch without it", () => {
    expect(urls({ isAdmin: false, can: holding("SALES"), capabilities: withoutWorkbook })).toEqual(["/order-requests", "/knowledge", "/news"])
  })

  it("adds stocktake and CRM for a manager, and nothing else", () => {
    const access = { isAdmin: false, can: holding("MANAGER"), capabilities: withWorkbook }
    expect(navGroupsFor(access).map((group) => group.label)).toEqual(["Navigation", "Manager"])
    expect(urls(access)).toEqual(["/dashboard", "/order-requests", "/knowledge", "/news", "/stocktake", "/crm"])
  })

  it("gives an admin the whole admin group, CRM and the console included", () => {
    expect(urls({ isAdmin: true, can: adminCan, capabilities: withWorkbook })).toEqual([
      "/dashboard",
      "/analytics",
      "/order-requests",
      "/knowledge",
      "/news",
      "/morning-brief",
      "/assistant",
      "/rules",
      "/stocktake",
      "/crm",
      "/admin",
      "/project",
    ])
  })

  it("shows the Rules hub only to people it has been switched on for", () => {
    expect(urls({ isAdmin: false, can: holding("MANAGER"), capabilities: withWorkbook })).not.toContain("/rules")
    expect(urls({ isAdmin: false, can: holding("MANAGER", ["page.rules"]), capabilities: withWorkbook })).toContain("/rules")
    expect(urls({ isAdmin: true, can: adminCan, capabilities: withoutWorkbook }).slice(0, 6)).toEqual(["/order-requests", "/knowledge", "/news", "/morning-brief", "/assistant", "/rules"])
  })

  it("never offers the admin console or the roadmap to a non-admin, whatever they are granted", () => {
    const everything = (key: PermissionKey) => PERMISSION_KEYS.includes(key)
    const all = urls({ isAdmin: false, can: everything, grouped: true, capabilities: withWorkbook })
    expect(all).not.toContain("/admin")
    expect(all).not.toContain("/project")
  })

  it("hides a page switched off for a role", () => {
    const noKnowledge = (key: PermissionKey) => key !== "page.knowledge" && holding("MANAGER")(key)
    expect(urls({ isAdmin: false, can: noKnowledge, capabilities: withWorkbook })).not.toContain("/knowledge")
  })

  it("shows Analytics and Assistant in every build, to the roles holding their page permission", () => {
    expect(urls({ isAdmin: false, can: holding("MANAGER"), capabilities: withWorkbook })).not.toEqual(expect.arrayContaining(["/analytics", "/assistant"]))
    const given = urls({ isAdmin: false, can: holding("MANAGER", ["page.analytics", "page.assistant"]), capabilities: withWorkbook })
    expect(given).toContain("/analytics")
    expect(given).toContain("/assistant")
    // Analytics needs the pricing workbook branch; the Assistant does not.
    const noWorkbook = urls({ isAdmin: true, can: adminCan, capabilities: withoutWorkbook })
    expect(noWorkbook).not.toContain("/analytics")
    expect(noWorkbook).toContain("/assistant")
  })

  it("collapses the old CRM pages into one entry that any of their permissions opens", () => {
    const only = (key: PermissionKey) => (k: PermissionKey) => k === key
    for (const key of ["page.customers", "page.customer-orders", "page.invoices", "page.import", "page.tradesheets"] as PermissionKey[]) {
      expect(urls({ isAdmin: false, can: only(key), capabilities: withoutWorkbook })).toEqual(["/crm"])
      expect(urls({ isAdmin: false, can: only(key), grouped: true, capabilities: withoutWorkbook })).toEqual(["/crm"])
    }
    expect(urls({ isAdmin: false, can: only("page.orders"), capabilities: withoutWorkbook })).not.toContain("/crm")
    const all = urls({ isAdmin: true, can: adminCan, grouped: true, capabilities: withWorkbook })
    for (const old of ["/customers", "/invoices", "/customer-orders", "/import", "/tradesheets"]) expect(all).not.toContain(old)
  })

  it("keeps the old entries' words so search still finds CRM", () => {
    const crm = navGroupsFor({ isAdmin: true, can: adminCan, grouped: true, capabilities: withWorkbook })
      .flatMap((g) => g.items)
      .find((i) => i.url === "/crm")
    expect(crm?.title).toBe("CRM")
    expect(crm?.keywords).toEqual(expect.arrayContaining(["customers", "invoices", "customer orders", "import", "trade sheets", "zoho"]))
  })

  it("lists each page once", () => {
    const all = urls({ isAdmin: true, can: adminCan, capabilities: withWorkbook })
    expect(new Set(all).size).toBe(all.length)
  })
})
