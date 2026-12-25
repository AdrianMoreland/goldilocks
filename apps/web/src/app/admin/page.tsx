import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Activity, Database, HeartPulse, MousePointerClick, Gauge, KeyRound, ScrollText, SquareTerminal, Store, Table2, Users } from "lucide-react"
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
import { OpsTab } from "./components/ops/ops-tab"
import { ActivityTab } from "./components/activity/activity-tab"
import { HealthTab } from "./components/health/health-tab"
import { ShopTextTab } from "./components/shop/shop-text-tab"

const TABS = [
    { value: "overview", label: "Overview", icon: Activity },
    { value: "health", label: "Health", icon: HeartPulse },
    // Who uses the app, when, where and what they do.
    { value: "activity", label: "Activity", icon: MousePointerClick },
    // The price-feed and import charts and the held cut-off; they left Analytics.
    { value: "ops", label: "Ops", icon: Gauge },
    { value: "logs", label: "Logs", icon: ScrollText },
    { value: "api", label: "API tester", icon: SquareTerminal },
    { value: "database", label: "Database", icon: Database },
    // The words the public shop shows for each product.
    { value: "shop", label: "Shop text", icon: Store },
    // The redesign's People tab; without the flag it stays out.
    ...(features.redesign ? ([{ value: "people", label: "People", icon: Users }] as const) : []),
    // Roles & permissions is where an admin hands the new pages (Assistant, Analytics tabs) to other roles.
    { value: "roles", label: "Roles & permissions", icon: KeyRound },
] as const

type TabValue = (typeof TABS)[number]["value"]

const isTab = (value: string | null): value is TabValue => TABS.some((t) => t.value === value)

/**
 * The admin console: system health, logs, an endpoint tester and a database
 * browser. The route is wrapped in RequireAdmin, and every call the tabs make
 * is admin-guarded again on the server. The open tab lives in the URL
 * (?tab=logs) so a refresh or a shared link lands in the same place.
 */
export default function AdminPage() {
    const [params, setParams] = useSearchParams()
    const requested = params.get("tab")
    const [opsRange, setOpsRange] = useState<Range>({ preset: "90d" })
    const tab: TabValue = isTab(requested) ? requested : "overview"

    return (
        <BaseLayout
            title="Admin Console"
            showLogo
            headerActions={() => (
                <>
                    {(tab === "ops" || tab === "activity") && <RangeSelect value={opsRange} onChange={setOpsRange} />}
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
                        {TABS.map(({ value, label, icon: Icon }) => (
                            <TabsTrigger key={value} value={value} className={features.redesign ? UNDERLINE_TAB : "cursor-pointer px-3.5"}>
                                <Icon /> {label}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <TabsContent value="overview">
                        <OverviewTab onOpenLogs={() => setParams({ tab: "logs" }, { replace: true })} />
                    </TabsContent>
                    <TabsContent value="health">
                        <HealthTab />
                    </TabsContent>
                    <TabsContent value="activity">
                        <ActivityTab range={opsRange} />
                    </TabsContent>
                    <TabsContent value="ops">
                        <OpsTab range={opsRange} />
                    </TabsContent>
                    <TabsContent value="logs">
                        <LogsTab />
                    </TabsContent>
                    <TabsContent value="api">
                        <ApiTesterTab />
                    </TabsContent>
                    <TabsContent value="database">
                        <DatabaseTab />
                    </TabsContent>
                    <TabsContent value="shop">
                        <ShopTextTab />
                    </TabsContent>
                    <TabsContent value="roles">
                        <RolesTab />
                    </TabsContent>
                    {features.redesign && (
                        <TabsContent value="people">
                            <PeopleTab />
                        </TabsContent>
                    )}
                </Tabs>
            </div>
        </BaseLayout>
    )
}
