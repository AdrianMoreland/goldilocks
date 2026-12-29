import {
  BarChart3,
  BookOpen,
  Inbox,
  ClipboardCheck,
  Workflow,
  Boxes,
  Contact,
  ListChecks,
  KanbanSquare,
  LayoutDashboard,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Sunrise,
  House,
  type LucideIcon,
} from "lucide-react"
import type { Capabilities, PermissionKey } from "@goldilocks/shared-types"
import { features, preview } from "@/config/features"
import { withManageNav } from "@/app/manage/sections"
import { pageName, type PageName } from "@/config/page-names"

export interface NavItem {
  title: string
  url: string
  icon: LucideIcon
  /** Hidden for branches without this capability. */
  requires?: "pricingWorkbook"
  /** Hidden from anyone whose role does not hold this page permission (Roles & permissions; the API enforces the same). */
  page?: PermissionKey
  /** Like `page`, but offered when the person holds any one of these. */
  anyPage?: PermissionKey[]
  /** Hidden from admins, who already have this page in their own Stock & orders group. */
  hideForAdmin?: boolean
  /** Its route only exists with the preview features on, so the link only shows then too. */
  preview?: boolean
  /** Extra words the command palette matches besides the title. */
  keywords?: string[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export interface NavAccess {
  isAdmin: boolean
  /** A manager or an admin; only Manage asks. */
  isManager?: boolean
  /** Whether the person holds a permission (an admin holds every one). */
  can: (key: PermissionKey) => boolean
  /** The redesign lists an admin's pages in two groups, Manager and Admin, as the prototype does. */
  grouped?: boolean
  capabilities: Pick<Capabilities, "pricingWorkbook">
}

const navGroups: NavGroup[] = [
  {
    label: "Navigation",
    items: [
      {
        title: "Pricing",
        url: "/dashboard",
        icon: LayoutDashboard,
        requires: "pricingWorkbook",
        page: "page.dashboard",
        keywords: ["dashboard", "prices", "spot", "products"],
      },
      {
        title: "Inventory",
        url: "/inventory",
        icon: Boxes,
        page: "page.inventory",
        hideForAdmin: true,
        preview: true,
        keywords: ["stock", "inventory", "in stock", "branch", "bars", "coins"],
      },
      {
        title: "Analytics",
        url: "/analytics",
        icon: BarChart3,
        requires: "pricingWorkbook",
        page: "page.analytics",
        keywords: ["charts", "reports", "profit", "margin", "sales", "trends"],
      },
      {
        title: "Order requests",
        url: "/order-requests",
        icon: Inbox,
        page: "page.order-requests",
        keywords: ["website orders", "online orders", "enquiries", "requests", "queue"],
      },
      {
        title: "SOP",
        url: "/knowledge",
        icon: BookOpen,
        page: "page.knowledge",
        keywords: ["procedures", "sop", "help", "how to"],
      },
      {
        title: "News",
        url: "/news",
        icon: Newspaper,
        page: "page.news",
        keywords: ["market news", "headlines", "gold", "silver"],
      },
      {
        title: "Morning brief",
        url: "/morning-brief",
        icon: Sunrise,
        page: "page.morning-brief",
        keywords: ["today", "brief", "collections", "tasks", "overnight"],
      },
      {
        title: "Assistant",
        url: "/assistant",
        icon: Sparkles,
        page: "page.assistant",
        keywords: ["assistant", "chat", "ai", "usage"],
      },
      {
        title: "Rules",
        url: "/rules",
        icon: Workflow,
        page: "page.rules",
        keywords: ["offers", "premium limits", "alerts", "checks", "segments", "assistant"],
      },
    ],
  },
]

const stocktakeItem: NavItem = { title: "Stocktake", url: "/stocktake", icon: ClipboardCheck, page: "page.stocktake", keywords: ["stock count", "month end"] }
/** One entry for Customers, Customer orders, Invoices, Import and Trade sheets; each tab inside keeps its own permission. */
const crmItem: NavItem = {
  title: "CRM",
  url: "/crm",
  icon: Contact,
  anyPage: ["page.customers", "page.customer-orders", "page.invoices", "page.import", "page.tradesheets"],
  keywords: [
    "customers", "customer", "client", "history", "customer orders", "orders", "invoices", "invoice", "zoho", "serial", "payment",
    "import", "upload", "bc report", "review", "trade sheets", "tradesheet", "monthly",
  ],
}

/** The redesign's stock and order pages. Admin only for now; the old pages stay for managers. */
const stockOrdersItems: NavItem[] = [
  { title: "Inventory", url: "/inventory", icon: Boxes, page: "page.inventory", keywords: ["stock", "bars", "coins", "stocktake", "month end"] },
  { title: "Orders", url: "/orders", icon: ListChecks, page: "page.orders", keywords: ["customer orders", "allocate", "collect", "sheet updates"] },
  crmItem,
]

const adminItems: NavItem[] = [
  { title: "Admin", url: "/admin", icon: ShieldCheck, keywords: ["admin", "logs", "errors", "health", "users"] },
  { title: "Project", url: "/project", icon: KanbanSquare, keywords: ["roadmap", "tasks", "plan"] },
]

/**
 * The pages a signed-in user is offered, by role permissions and branch. The sidebar and the command palette both read
 * this, so they cannot drift apart. It is discoverability only: every route and API call enforces access on its own.
 */
export function navGroupsFor(access: NavAccess): NavGroup[] {
  const groups = pageGroupsFor(access)
  const shown = preview.v15 ? withManageNav(groups, access) : groups
  const withHome = preview.v17 && access.capabilities.pricingWorkbook ? withToday(shown) : shown
  return preview.v14 ? plainMenu(withHome, access) : withHome
}

/** The everyday pages first and Reports after them (`preview.v14`). A page not named here goes before Reports. */
const PAGE_ORDER = ["/today", "/morning-brief", "/dashboard", "/order-requests", "/orders", "/crm", "/inventory", "/stocktake", "/news", "/assistant", "/analytics"]
/** Help, then the pages that run the app, at the bottom. */
const BOTTOM_ORDER = ["/knowledge", "/rules", "/manage", "/admin", "/project"]
/** The names these pages had, still found by search. */
const OLD_NAMES: Record<string, PageName> = { "/knowledge": "SOP", "/crm": "CRM", "/analytics": "Analytics", "/inventory": "Inventory" }

function plainMenu(groups: NavGroup[], { can, isAdmin }: NavAccess): NavGroup[] {
  // With the shared tools (v12) the assistant is on every page. Its Usage tab stays reachable: from Manage for an
  // admin, and otherwise from this entry.
  const onEveryPage = preview.v12 && can("assistant.use") && (!can("assistant.usage") || (isAdmin && preview.v15))
  const items = groups
    .flatMap((group) => group.items)
    .filter((item) => !(onEveryPage && item.url === "/assistant"))
    .map((item) => {
      const old = OLD_NAMES[item.url]
      return old ? { ...item, title: pageName(old), keywords: [...(item.keywords ?? []), old] } : item
    })
  const place = (url: string) => {
    const at = PAGE_ORDER.indexOf(url)
    return at < 0 ? PAGE_ORDER.indexOf("/analytics") - 0.5 : at
  }
  const pages = items.filter((item) => !BOTTOM_ORDER.includes(item.url)).sort((a, b) => place(a.url) - place(b.url))
  const bottom = items.filter((item) => BOTTOM_ORDER.includes(item.url)).sort((a, b) => BOTTOM_ORDER.indexOf(a.url) - BOTTOM_ORDER.indexOf(b.url))
  return [
    { label: "Pages", items: pages },
    { label: bottom.some((item) => item.url !== "/knowledge") ? "Help and manage" : "Help", items: bottom },
  ].filter((group) => group.items.length > 0)
}

const todayItem: NavItem = { title: "Today", url: "/today", icon: House, keywords: ["home", "start"] }
/** First in the first group (preview v17). */
const withToday = ([first, ...rest]: NavGroup[]): NavGroup[] =>
  first ? [{ ...first, items: [todayItem, ...first.items] }, ...rest] : [{ label: "Navigation", items: [todayItem] }]

function pageGroupsFor({ isAdmin, can, grouped, capabilities }: NavAccess): NavGroup[] {
  const offered = (item: NavItem) =>
    (!item.requires || capabilities[item.requires]) &&
    (!item.page || can(item.page)) &&
    (!item.anyPage || item.anyPage.some(can)) &&
    !(item.hideForAdmin && isAdmin) &&
    (!item.preview || features.redesign)
  const visible = navGroups
    .map((group) => ({ ...group, items: group.items.filter(offered) }))
    .filter((group) => group.items.length > 0)
  const extra = (label: string, items: NavItem[]): NavGroup[] => {
    const shown = items.filter((item) => (!item.page || can(item.page)) && (!item.anyPage || item.anyPage.some(can)))
    return shown.length > 0 ? [{ label, items: shown }] : []
  }
  // With the grouped redesign CRM sits in Stock & orders; otherwise it joins Stocktake.
  const stocktakeAndOrders = grouped ? [stocktakeItem] : [stocktakeItem, crmItem]
  if (isAdmin && grouped) {
    return [...visible, ...extra("Stock & orders", stockOrdersItems), { label: "Admin", items: adminItems }]
  }
  if (isAdmin) {
    return [...visible, { label: "Admin", items: [...stocktakeAndOrders, ...adminItems] }]
  }
  // Anyone else: the redesign's stock pages they were given sit with Inventory, the rest under "Manager".
  const given = grouped ? stockOrdersItems.filter((item) => item.url !== "/inventory") : []
  return [...visible, ...extra("Stock & orders", given), ...extra("Manager", stocktakeAndOrders)]
}
