import { Link, useSearchParams } from "react-router-dom"
import { Activity, Database, Gauge, KeyRound, ScrollText, SquareTerminal, Table2, Users } from "lucide-react"
import { useRedesign } from "@/replica/mode"
import { OpsTab } from "./components/ops/ops-tab"
import { useState } from "react"
import { RangeSelect, type Range } from "@/app/analytics/components/range"
import { BaseLayout } from "@/components/layouts/base-layout"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { features } from "@/config/features"
import { UNDERLINE_TAB, UNDERLINE_TAB_LIST } from "@/lib/underline-tabs"
import { OverviewTab } from "./components/overview/overview-tab"
import { LogsTab } from "./components/logs/logs-tab"
import { ApiTesterTab } from "./components/api-tester/api-tester-tab"
import { DatabaseTab } from "./components/database/database-tab"
import { PeopleTab } from "./components/people/people-tab"
import { RolesTab } from "./components/roles/roles-tab"

const TABS = [
    { value: "overview", label: "Overview", icon: Activity },
    { value: "logs", label: "Logs", icon: ScrollText },
    { value: "api", label: "API tester", icon: SquareTerminal },
    { value: "database", label: "Database", icon: Database },
    // The redesign's People and Roles & permissions; without the flag the console is unchanged.
    ...(features.redesign
        ? ([
              { value: "people", label: "People", icon: Users },
              { value: "roles", label: "Roles & permissions", icon: KeyRound },
          ] as const)
        : []),
] as const

type TabValue = (typeof TABS)[number]["value"]

const OPS_TAB = { value: "ops", label: "Ops", icon: Gauge } as const
const isTab = (value: string | null, tabs: readonly { value: string }[]): value is TabValue => tabs.some((t) => t.value === value)

/**
 * The admin console: system health, logs, an endpoint tester and a database
 * browser. The route is wrapped in RequireAdmin, and every call the tabs make
 * is admin-guarded again on the server. The open tab lives in the URL
 * (?tab=logs) so a refresh or a shared link lands in the same place.
 */
export default function AdminPage() {
    const [params, setParams] = useSearchParams()
    const requested = params.get("tab")
    const redesign = useRedesign()
    const [opsRange, setOpsRange] = useState<Range>({ preset: "90d" })
    // Redesign: an Ops tab right after Overview, with the feed and import charts that leave Analytics.
    const tabs = redesign ? [TABS[0], OPS_TAB, ...TABS.slice(1)] : TABS
    const tab = (isTab(requested, tabs) ? requested : "overview") as TabValue | "ops"

    return (
        <BaseLayout
            title="Admin Console"
            showLogo
            headerActions={() => (
                <>
                {redesign && tab === "ops" && <RangeSelect value={opsRange} onChange={setOpsRange} />}
                <Button asChild variant="outline" size="sm" className="cursor-pointer">
                    <Link to="/dashboard">
                        <Table2 /> Pricing workbook
                    </Link>
                </Button>
                </>
            )}
        >
            <div className="px-4 lg:px-6">
                <Tabs value={tab} onValueChange={(value) => setParams(value === "overview" ? {} : { tab: value }, { replace: true })} className="gap-4">
                    <TabsList className={features.redesign ? UNDERLINE_TAB_LIST : "h-10 w-full justify-start overflow-x-auto sm:w-fit"}>
                        {tabs.map(({ value, label, icon: Icon }) => (
                            <TabsTrigger key={value} value={value} className={features.redesign ? UNDERLINE_TAB : "cursor-pointer px-3.5"}>
                                <Icon /> {label}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <TabsContent value="overview">
                        <OverviewTab onOpenLogs={() => setParams({ tab: "logs" }, { replace: true })} />
                    </TabsContent>
                    {redesign && (
                        <TabsContent value="ops">
                            <OpsTab range={opsRange} />
                        </TabsContent>
                    )}
                    <TabsContent value="logs">
                        <LogsTab />
                    </TabsContent>
                    <TabsContent value="api">
                        <ApiTesterTab />
                    </TabsContent>
                    <TabsContent value="database">
                        <DatabaseTab />
                    </TabsContent>
                    {features.redesign && (
                        <>
                            <TabsContent value="people">
                                <PeopleTab />
                            </TabsContent>
                            <TabsContent value="roles">
                                <RolesTab />
                            </TabsContent>
                        </>
                    )}
                </Tabs>
            </div>
        </BaseLayout>
    )
}
