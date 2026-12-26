import { Suspense, lazy, useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { ChevronDown } from "lucide-react"
import { homePathFor } from "@goldilocks/shared-types"
import { useMyPermissions } from "@/api/permissions.api"
import { useAuth } from "@/contexts/auth-context"
import { RequireAuth } from "@/components/auth/require-auth"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Button } from "@/components/ui/button"
import { LoadingSpinner } from "@/components/ui/loading-spinner"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RangeSelect, type Range } from "@/app/analytics/components/range"
import { preview } from "@/config/features"
import { cn } from "@/lib/utils"
import { MANAGE_GROUPS, manageSectionsFor, type ManageSection } from "./sections"

const PeopleTab = lazy(() => import("@/app/admin/components/people/people-tab").then((m) => ({ default: m.PeopleTab })))
const RolesTab = lazy(() => import("@/app/admin/components/roles/roles-tab").then((m) => ({ default: m.RolesTab })))
const ActivityTab = lazy(() => import("@/app/admin/components/activity/activity-tab").then((m) => ({ default: m.ActivityTab })))
const ShopTextTab = lazy(() => import("@/app/admin/components/shop/shop-text-tab").then((m) => ({ default: m.ShopTextTab })))
const OverviewTab = lazy(() => import("@/app/admin/components/overview/overview-tab").then((m) => ({ default: m.OverviewTab })))
const HealthTab = lazy(() => import("@/app/admin/components/health/health-tab").then((m) => ({ default: m.HealthTab })))
const OpsTab = lazy(() => import("@/app/admin/components/ops/ops-tab").then((m) => ({ default: m.OpsTab })))
const LogsTab = lazy(() => import("@/app/admin/components/logs/logs-tab").then((m) => ({ default: m.LogsTab })))
const ApiTesterTab = lazy(() => import("@/app/admin/components/api-tester/api-tester-tab").then((m) => ({ default: m.ApiTesterTab })))
const DatabaseTab = lazy(() => import("@/app/admin/components/database/database-tab").then((m) => ({ default: m.DatabaseTab })))
const AdminActions = lazy(() => import("@/app/admin/components/admin-actions").then((m) => ({ default: m.AdminActions })))
const ModesSection = lazy(() => import("./modes-section"))
const Rules = lazy(() => import("@/app/rules/page"))
const Project = lazy(() => import("@/app/project/page"))
const ImportHub = lazy(() => import("@/app/import/page").then((m) => ({ default: m.ImportHubContent })))
const Tradesheets = lazy(() => import("@/app/tradesheets/page"))
const AssistantReports = lazy(() => import("@/app/assistant/assistant-page").then((m) => ({ default: m.AssistantReports })))

/** /manage and /manage/:section. While the switch is off it is `off`: the not-found page the router hands it. */
export default function ManageRoute({ off }: { off: React.ReactNode }) {
    if (!preview.v15) return <>{off}</>
    return (
        <RequireAuth>
            <ManagePage />
        </RequireAuth>
    )
}

function ManagePage() {
    const { section: requested } = useParams()
    const { isAdmin, isManager, capabilities } = useAuth()
    const { can, isPending } = useMyPermissions()
    const [range, setRange] = useState<Range>({ preset: "90d" })

    if (!isAdmin && isPending) {
        return (
            <div className="flex h-svh items-center justify-center">
                <LoadingSpinner />
            </div>
        )
    }

    const sections = manageSectionsFor({ isAdmin, isManager, can, capabilities })
    if (sections.length === 0) return <Navigate to={homePathFor(capabilities)} replace />
    const section = sections.find((s) => s.id === requested)
    // No section named, an unknown one, or one this person may not open: none of it is rendered.
    if (!section) return <Navigate to={`/manage/${sections[0].id}`} replace />
    const ranged = section.id === "ops" || section.id === "activity"

    return (
        <BaseLayout title="Manage" headerActions={ranged ? () => <RangeSelect value={range} onChange={setRange} /> : undefined}>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-0">
                <div className="px-4 lg:pr-0 lg:pl-6">
                    <PhoneMenu sections={sections} active={section} />
                    <div className="hidden lg:sticky lg:top-4 lg:block">
                        <SideMenu sections={sections} active={section.id} />
                    </div>
                </div>
                <section aria-label={section.label} className="flex min-w-0 flex-col gap-4">
                    <h2 className="px-4 text-lg font-semibold lg:px-6">{section.label}</h2>
                    {/* Keyed by section, so a screen's own state never carries into the next one. */}
                    <Suspense key={section.id} fallback={<LoadingSpinner />}>
                        <Screen id={section.id} range={range} />
                    </Suspense>
                </section>
            </div>
        </BaseLayout>
    )
}

function SideMenu({ sections, active, onPick }: { sections: ManageSection[]; active: string; onPick?: () => void }) {
    return (
        <nav aria-label="Manage sections" className="flex flex-col gap-3">
            {MANAGE_GROUPS.map((group) => {
                const items = sections.filter((s) => s.group === group)
                if (items.length === 0) return null
                return (
                    <div key={group}>
                        <div className="text-muted-foreground px-2.5 pb-1 text-[11px] font-semibold tracking-wide uppercase">{group}</div>
                        <ul>
                            {items.map((s) => (
                                <li key={s.id}>
                                    <Link
                                        to={`/manage/${s.id}`}
                                        onClick={onPick}
                                        aria-current={s.id === active ? "page" : undefined}
                                        className={cn(
                                            "focus-visible:ring-ring/50 flex items-center rounded-lg px-2.5 py-1.5 text-sm transition-colors outline-none focus-visible:ring-[3px] max-lg:min-h-[44px]",
                                            s.id === active ? "bg-accent text-foreground font-medium" : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                                        )}
                                    >
                                        {s.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                )
            })}
        </nav>
    )
}

/** Below lg the menu is one button naming the open section; the list opens over the page. */
function PhoneMenu({ sections, active }: { sections: ManageSection[]; active: ManageSection }) {
    const [open, setOpen] = useState(false)
    return (
        <div className="lg:hidden">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="min-h-[44px] w-full justify-between">
                        <span className="truncate">
                            {active.group} · {active.label}
                        </span>
                        <ChevronDown className="size-4 shrink-0" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="max-h-[70svh] w-[calc(100vw-2rem)] max-w-sm overflow-y-auto p-2">
                    <SideMenu sections={sections} active={active.id} onPick={() => setOpen(false)} />
                </PopoverContent>
            </Popover>
        </div>
    )
}

function Padded({ children }: { children: React.ReactNode }) {
    return <div className="px-4 lg:px-6">{children}</div>
}

/** The screen as it was on its old page. */
function Screen({ id, range }: { id: string; range: Range }) {
    const navigate = useNavigate()
    switch (id) {
        case "people":
            return <Padded><PeopleTab /></Padded>
        case "roles":
            return <Padded><RolesTab /></Padded>
        case "activity":
            return <Padded><ActivityTab range={range} /></Padded>
        case "modes":
            return <ModesSection />
        case "products":
            return <Padded><div className="max-w-2xl"><AdminActions /></div></Padded>
        case "shop":
            return <Padded><ShopTextTab /></Padded>
        case "rules":
            return <Rules embedded />
        case "import":
            return <ImportHub />
        case "tradesheets":
            return <Padded><Tradesheets embedded /></Padded>
        case "assistant":
            return <Padded><AssistantReports /></Padded>
        case "overview":
            return <Padded><OverviewTab onOpenLogs={() => void navigate("/manage/logs")} /></Padded>
        case "health":
            return <Padded><HealthTab /></Padded>
        case "ops":
            return <Padded><OpsTab range={range} /></Padded>
        case "logs":
            return <Padded><LogsTab /></Padded>
        case "api":
            return <Padded><ApiTesterTab /></Padded>
        case "database":
            return <Padded><DatabaseTab /></Padded>
        case "project":
            return <Project embedded />
        default:
            return null
    }
}
