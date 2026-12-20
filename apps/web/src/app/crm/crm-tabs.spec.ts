import { describe, expect, it } from "vitest"
import type { PermissionKey } from "@goldilocks/shared-types"
import { canSeeCrm, defaultCrmTab, importEntry, legacyCrmPath, visibleCrmTabs, visibleImportTabs } from "./crm-tabs"

const holding = (...keys: PermissionKey[]) => (key: PermissionKey) => keys.includes(key)
const ids = (tabs: { id: string }[]) => tabs.map((t) => t.id)

describe("the Documents tab", () => {
    it("shows last, only to someone holding page.documents", () => {
        const all = holding("page.customers", "page.customer-orders", "page.invoices", "page.documents")
        expect(ids(visibleCrmTabs(all))).toEqual(["customers", "customer-orders", "invoices", "documents"])
        expect(ids(visibleCrmTabs(holding("page.customers")))).toEqual(["customers"])
        expect(defaultCrmTab(holding("page.documents"))?.path).toBe("/crm/documents")
        expect(canSeeCrm(holding("page.documents"))).toBe(true)
    })
})

describe("visibleCrmTabs", () => {
    it("shows all three tabs, in order, to someone who holds every page", () => {
        const can = holding("page.invoices", "page.customer-orders", "page.customers")
        expect(ids(visibleCrmTabs(can))).toEqual(["customers", "customer-orders", "invoices"])
        expect(defaultCrmTab(can)?.id).toBe("customers")
    })

    it("hides a tab the person cannot open", () => {
        expect(ids(visibleCrmTabs(holding("page.customer-orders", "page.invoices")))).toEqual(["customer-orders", "invoices"])
    })

    it("lands on the first allowed tab", () => {
        expect(defaultCrmTab(holding("page.invoices"))?.path).toBe("/crm/invoices")
        expect(defaultCrmTab(holding("page.customer-orders", "page.invoices"))?.path).toBe("/crm/customer-orders")
    })

    it("has no default when nothing is allowed", () => {
        expect(defaultCrmTab(holding())).toBeNull()
        expect(visibleCrmTabs(holding("page.orders"))).toEqual([])
    })
})

describe("the import area", () => {
    it("follows page.import and page.tradesheets", () => {
        expect(ids(visibleImportTabs(holding("page.tradesheets")))).toEqual(["tradesheets"])
        expect(importEntry(holding("page.import", "page.tradesheets"))?.path).toBe("/crm/import")
        expect(importEntry(holding("page.tradesheets"))?.path).toBe("/crm/tradesheets")
        expect(importEntry(holding("page.customers"))).toBeNull()
    })
})

describe("canSeeCrm", () => {
    it("is true when any CRM key is allowed", () => {
        expect(canSeeCrm(holding("page.tradesheets"))).toBe(true)
        expect(canSeeCrm(holding("page.invoices"))).toBe(true)
        expect(canSeeCrm(holding("page.orders", "page.inventory"))).toBe(false)
    })
})

describe("legacyCrmPath", () => {
    it("maps each old address to its new one", () => {
        expect(legacyCrmPath("/customers")).toBe("/crm/customers")
        expect(legacyCrmPath("/invoices")).toBe("/crm/invoices")
        expect(legacyCrmPath("/customer-orders")).toBe("/crm/customer-orders")
        expect(legacyCrmPath("/import")).toBe("/crm/import")
        expect(legacyCrmPath("/tradesheets")).toBe("/crm/tradesheets")
    })

    it("keeps the id, the query string and the hash", () => {
        expect(legacyCrmPath("/customers/42")).toBe("/crm/customers/42")
        expect(legacyCrmPath("/invoices/7", "?tab=payments", "#x")).toBe("/crm/invoices/7?tab=payments#x")
        expect(legacyCrmPath("/customer-orders", "?status=ALL")).toBe("/crm/customer-orders?status=ALL")
    })

    it("tolerates a trailing slash and ignores other paths", () => {
        expect(legacyCrmPath("/customers/")).toBe("/crm/customers")
        expect(legacyCrmPath("/orders")).toBeNull()
        expect(legacyCrmPath("/crm/customers")).toBeNull()
        expect(legacyCrmPath("/customers/1/extra")).toBeNull()
    })
})
