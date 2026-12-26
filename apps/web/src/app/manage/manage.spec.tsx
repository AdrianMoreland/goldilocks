// @vitest-environment jsdom
import { Suspense } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter, useLocation } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey, type PermissionRole } from "@goldilocks/shared-types"
import { AppRouter } from "@/components/router/app-router"
import { navGroupsFor } from "@/config/nav"
import { preview } from "@/config/features"

const who = vi.hoisted(() => ({ role: "ADMIN" as "ADMIN" | "MANAGER" | "SALES", extra: [] as string[] }))
const held = (role: PermissionRole, extra: string[] = []) => {
    const keys = new Set<string>([...DEFAULT_ROLE_PERMISSIONS[role], ...extra])
    return (key: PermissionKey) => keys.has(key)
}

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        isAuthenticated: true,
        isLoading: false,
        isAdmin: who.role === "ADMIN",
        isManager: who.role !== "SALES",
        capabilities: { pricingWorkbook: true, assistant: true },
    }),
}))
vi.mock("@/api/permissions.api", () => ({ useMyPermissions: () => ({ can: held(who.role, who.extra), isPending: false }) }))
vi.mock("@/components/layouts/base-layout", () => ({ BaseLayout: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

// The screens themselves are unchanged and have their own tests: each stands in as its name.
const stub = vi.hoisted(() => (name: string) => () => <p>screen: {name}</p>)
vi.mock("@/app/admin/page", () => ({ default: stub("old admin") }))
vi.mock("@/app/rules/page", () => ({ default: stub("rules") }))
vi.mock("@/app/project/page", () => ({ default: stub("project") }))
vi.mock("@/app/errors/not-found/page", () => ({ default: stub("not found") }))
vi.mock("@/app/dashboard/page", () => ({ default: stub("dashboard") }))
vi.mock("@/app/admin/components/people/people-tab", () => ({ PeopleTab: stub("people") }))
vi.mock("@/app/admin/components/logs/logs-tab", () => ({ LogsTab: stub("logs") }))
vi.mock("@/app/admin/components/overview/overview-tab", () => ({ OverviewTab: stub("overview") }))
vi.mock("@/app/import/page", () => ({ ImportHubContent: stub("import") }))
vi.mock("./modes-section", () => ({ default: stub("modes") }))

function Where() {
    const { pathname, search } = useLocation()
    return <output>{pathname + search}</output>
}

async function open(address: string, shows: string) {
    render(
        <MemoryRouter initialEntries={[address]}>
            <Suspense>
                <AppRouter />
            </Suspense>
            <Where />
        </MemoryRouter>,
    )
    await screen.findByText(`screen: ${shows}`, {}, { timeout: 10_000 })
    return screen.getByRole("status").textContent
}

const menu = (role: PermissionRole, extra: string[] = []) =>
    navGroupsFor({ isAdmin: role === "ADMIN", isManager: role !== "SALES", can: held(role, extra), grouped: true, capabilities: { pricingWorkbook: true } })
        .flatMap((group) => group.items.map((item) => item.url))

afterEach(() => {
    preview.v15 = false
    who.role = "ADMIN"
    who.extra = []
    cleanup()
})

describe("Manage switched off", () => {
    it("leaves the old addresses and the menu as they were", async () => {
        expect(await open("/admin?tab=logs", "old admin")).toBe("/admin?tab=logs")
        cleanup()
        expect(await open("/rules", "rules")).toBe("/rules")
        cleanup()
        await open("/manage", "not found")
        expect(menu("ADMIN")).toEqual(expect.arrayContaining(["/admin", "/project", "/rules"]))
        expect(menu("MANAGER")).not.toContain("/manage")
    })
})

describe("Manage switched on", () => {
    it("lands every old address on its section", async () => {
        preview.v15 = true
        for (const [from, to, shows] of [
            ["/admin", "/manage/overview", "overview"],
            ["/admin?tab=logs", "/manage/logs", "logs"],
            ["/admin?tab=people", "/manage/people", "people"],
            ["/rules?section=offers", "/manage/rules?section=offers", "rules"],
            ["/project?view=design", "/manage/project?view=design", "project"],
        ]) {
            expect(await open(from, shows)).toBe(to)
            cleanup()
        }
        expect(menu("ADMIN")).toContain("/manage")
        for (const gone of ["/admin", "/project", "/rules"]) expect(menu("ADMIN")).not.toContain(gone)
    })

    it("sends a manager who types an admin section to their own first one", async () => {
        preview.v15 = true
        who.role = "MANAGER"
        for (const address of ["/manage/logs", "/manage/people", "/manage/database", "/manage/rules"]) {
            expect(await open(address, "modes")).toBe("/manage/modes")
            cleanup()
        }
        // The old admin and project addresses keep their admin guard.
        expect(await open("/admin?tab=logs", "dashboard")).toBe("/dashboard")
        cleanup()
        expect(await open("/project", "dashboard")).toBe("/dashboard")
        expect(menu("MANAGER")).toContain("/manage")
    })

    it("opens Import to whoever holds its permission, and nothing to Sales without one", async () => {
        preview.v15 = true
        who.role = "SALES"
        expect(await open("/manage/import", "dashboard")).toBe("/dashboard")
        expect(menu("SALES")).not.toContain("/manage")
        cleanup()
        who.extra = ["page.import"]
        expect(await open("/manage/import", "import")).toBe("/manage/import")
        cleanup()
        expect(await open("/manage/modes", "import")).toBe("/manage/import")
        expect(menu("SALES", ["page.import"])).toContain("/manage")
    })
})
