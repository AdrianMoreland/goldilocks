import { lazy } from 'react'
import { Navigate } from 'react-router-dom'
import { useHomePath } from '@/app/today/home'
import { RequireAdmin, RequireAuth, RequirePage } from '@/components/auth/require-auth'
import { features } from '@/config/features'
import { MovedToManage } from '@/app/manage/moved'

// Lazy load components for better performance
const Landing = lazy(() => import('@/app/landing/page'))
const Today = lazy(() => import('@/app/today/page'))
const Dashboard = lazy(() => import('@/app/dashboard/page'))
const Board = lazy(() => import('@/app/board/page'))
const CustomerScreen = lazy(() => import('@/app/board/customer/page'))
const Dashboard2 = lazy(() => import('@/app/dashboard-2/page'))
const Admin = lazy(() => import('@/app/admin/page'))
const Manage = lazy(() => import('@/app/manage/page'))
const Project = lazy(() => import('@/app/project/page'))
const Project2 = lazy(() => import('@/app/project2/page'))
const Stocktake = lazy(() => import('@/app/stocktake/page'))
const StocktakeDetail = lazy(() => import('@/app/stocktake/detail/page'))
const Inventory = lazy(() => import('@/app/inventory/page'))
const Analytics = lazy(() => import('@/app/analytics/page'))
const ManagementFigures = lazy(() => import('@/app/analytics/management/page'))
const Settings = lazy(() => import('@/app/settings/page'))
const Assistant = lazy(() => import('@/app/assistant/page'))
const News = lazy(() => import('@/app/news/page'))
const MorningBrief = lazy(() => import('@/app/morning-brief/page'))
const Orders = lazy(() => import('@/app/orders/page'))
const OrderRequests = lazy(() => import('@/app/order-requests/page'))
const Notebook = lazy(() => import('@/app/notebook/page'))
const CrmCustomers = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmCustomersTab })))
const CrmCustomerOrders = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmCustomerOrdersTab })))
const CrmInvoices = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmInvoicesTab })))
const CrmDocuments = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmDocumentsTab })))
const CrmImport = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmImportPage })))
const CrmTradesheets = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmTradesheetsPage })))
const CrmIndex = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.CrmIndex })))
const LegacyRedirect = lazy(() => import('@/app/crm/pages').then((m) => ({ default: m.LegacyRedirect })))
const CustomerDetail = lazy(() => import('@/app/customers/detail/page'))
const InvoiceDetail = lazy(() => import('@/app/invoices/detail/page'))
const KnowledgeCenter = lazy(() => import('@/app/knowledge/page'))
const Rules = lazy(() => import('@/app/rules/page'))
const KnowledgeAll = lazy(() => import('@/app/knowledge/all/page'))
const KnowledgeBusinessCentral = lazy(() => import('@/app/knowledge/business-central/page'))
const KnowledgeArticle = lazy(() => import('@/app/knowledge/article/page'))
const Mail = lazy(() => import('@/app/mail/page'))
const Tasks = lazy(() => import('@/app/tasks/page'))
const Chat = lazy(() => import('@/app/chat/page'))
const Calendar = lazy(() => import('@/app/calendar/page'))
const Users = lazy(() => import('@/app/users/page'))
const FAQs = lazy(() => import('@/app/faqs/page'))
const Pricing = lazy(() => import('@/app/pricing/page'))

// Auth pages
const SignIn = lazy(() => import('@/app/auth/sign-in/page'))
const AcceptInvite = lazy(() => import('@/app/auth/accept-invite/page'))
const SignIn2 = lazy(() => import('@/app/auth/sign-in-2/page'))
const SignIn3 = lazy(() => import('@/app/auth/sign-in-3/page'))
const SignUp = lazy(() => import('@/app/auth/sign-up/page'))
const SignUp2 = lazy(() => import('@/app/auth/sign-up-2/page'))
const SignUp3 = lazy(() => import('@/app/auth/sign-up-3/page'))
const ForgotPassword = lazy(() => import('@/app/auth/forgot-password/page'))
const ForgotPassword2 = lazy(() => import('@/app/auth/forgot-password-2/page'))
const ForgotPassword3 = lazy(() => import('@/app/auth/forgot-password-3/page'))

// Error pages
const Unauthorized = lazy(() => import('@/app/errors/unauthorized/page'))
const Forbidden = lazy(() => import('@/app/errors/forbidden/page'))
const NotFound = lazy(() => import('@/app/errors/not-found/page'))
const InternalServerError = lazy(() => import('@/app/errors/internal-server-error/page'))
const UnderMaintenance = lazy(() => import('@/app/errors/under-maintenance/page'))

// Settings pages
const UserSettings = lazy(() => import('@/app/settings/user/page'))
const AccountSettings = lazy(() => import('@/app/settings/account/page'))
const BillingSettings = lazy(() => import('@/app/settings/billing/page'))
const AppearanceSettings = lazy(() => import('@/app/settings/appearance/page'))
const NotificationSettings = lazy(() => import('@/app/settings/notifications/page'))
const ConnectionSettings = lazy(() => import('@/app/settings/connections/page'))

/** The landing page differs by branch: UK branches have no Pricing Workbook. */
function HomeRedirect() {
  return <Navigate to={useHomePath().slice(1)} replace />
}

export interface RouteConfig {
  path: string
  element: React.ReactNode
  children?: RouteConfig[]
}

export const routes: RouteConfig[] = [
  // Default route - redirect to dashboard
  // Use relative path "dashboard" instead of "/dashboard" for basename compatibility
  {
    path: "/",
    element: <RequireAuth><HomeRedirect /></RequireAuth>
  },

  // Landing Page
  {
    path: "/landing",
    element: <Landing />
  },

  // Today (preview v17): no permission of its own; each block checks the permission of what it shows.
  { path: "/today", element: <Today off={<NotFound />} /> },

  // Dashboard Routes
  {
    path: "/dashboard",
    element: <RequirePage page="page.dashboard" capability="pricingWorkbook"><Dashboard /></RequirePage>
  },
  // Price board: full-screen live prices for an iPad or a branch screen; same access as the dashboard
  {
    path: "/board",
    element: <RequirePage page="page.dashboard" capability="pricingWorkbook"><Board /></RequirePage>
  },
  // Customer screen: the board's selling prices only, for a screen a customer sees; same access as the board
  {
    path: "/board/customer",
    element: <RequirePage page="page.dashboard" capability="pricingWorkbook"><CustomerScreen /></RequirePage>
  },
  // Admin console — admins only; the API enforces the same on every call it makes
  {
    path: "/admin",
    element: <RequireAdmin><MovedToManage section="admin"><Admin /></MovedToManage></RequireAdmin>
  },
  // Manage (preview v15): each section has its own guard; with the switch off these are not found.
  { path: "/manage", element: <Manage off={<NotFound />} /> },
  { path: "/manage/:section", element: <Manage off={<NotFound />} /> },
  // Project Management (the roadmap) — admins only; the API enforces the same on every call
  {
    path: "/project",
    element: <RequireAdmin><MovedToManage section="project"><Project /></MovedToManage></RequireAdmin>
  },
  // The roadmap tool being rebuilt (roadmap 1.20), developed beside /project and replacing it when complete — admins only
  {
    path: "/project2",
    // With the redesign on, the rebuilt roadmap lives on /project, so the old address just goes there.
    element: features.redesign
      ? <RequireAdmin><Navigate to="/project" replace /></RequireAdmin>
      : <RequireAdmin><Project2 /></RequireAdmin>
  },
  // Market news (F-22): every role, any branch; the API enforces the same.
  { path: "/news", element: <RequirePage page="page.news"><News /></RequirePage> },
  // Morning brief (F-21): each part also needs its own page's permission; the API decides what is sent.
  { path: "/morning-brief", element: <RequirePage page="page.morning-brief"><MorningBrief /></RequirePage> },
  // Analytics: each tab inside checks its own permission; the API refuses the rest.
  { path: "/analytics", element: <RequirePage page="page.analytics" capability="pricingWorkbook"><Analytics /></RequirePage> },
  { path: "/analytics/management", element: <RequireAdmin><ManagementFigures /></RequireAdmin> },
  // Assistant: Chat for anyone holding the page; its Usage tab needs assistant.usage as well.
  // The page needs its page permission and an assistant branch; what can be asked inside follows useAssistantAccess().
  { path: "/assistant", element: <RequirePage page="page.assistant" capability="assistant"><Assistant /></RequirePage> },
  // The redesign's stock and order pages: admins only for now (the API enforces the same).
  ...(features.redesign
    ? [
        // Inventory for every signed-in user; editing and the month-end tab are for admins and managers (the API enforces the same)
        { path: "/inventory", element: <RequirePage page="page.inventory"><Inventory /></RequirePage> },
        // Settings replaces the unused template pages; their old addresses land on it.
        { path: "/settings", element: <RequireAuth><Settings /></RequireAuth> },
        // The old read-only stock page, kept so saved links still land on Inventory
        { path: "/stock", element: <Navigate to="/inventory" replace /> },
        { path: "/orders", element: <RequirePage page="page.orders"><Orders /></RequirePage> },
      ]
    : []),
  // Website order requests (F-32); the API enforces the same permission on every call
  { path: "/order-requests", element: <RequirePage page="page.order-requests"><OrderRequests /></RequirePage> },
  // Month-end stocktake: admins and managers; the API enforces the same on every call
  {
    path: "/stocktake",
    element: <RequirePage page="page.stocktake"><Stocktake /></RequirePage>
  },
  // Notebook: its own small window, without the app menu (lib/open-notebook.ts)
  { path: "/notebook", element: <RequirePage page="page.notebook"><Notebook /></RequirePage> },
  {
    path: "/stocktake/:id",
    element: <RequirePage page="page.stocktake"><StocktakeDetail /></RequirePage>
  },
  // CRM: Customers, Customer orders and Invoices on one page; Import and Trade sheets (roadmap 1.19) sit behind its
  // header button. Each tab keeps the permission its own page had, and the API enforces the same on every call.
  { path: "/crm", element: <RequireAuth><CrmIndex /></RequireAuth> },
  { path: "/crm/customers", element: <RequirePage page="page.customers"><CrmCustomers /></RequirePage> },
  { path: "/crm/customers/:id", element: <RequirePage page="page.customers"><CustomerDetail /></RequirePage> },
  { path: "/crm/customer-orders", element: <RequirePage page="page.customer-orders"><CrmCustomerOrders /></RequirePage> },
  { path: "/crm/invoices", element: <RequirePage page="page.invoices"><CrmInvoices /></RequirePage> },
  { path: "/crm/invoices/:id", element: <RequirePage page="page.invoices"><InvoiceDetail /></RequirePage> },
  { path: "/crm/documents", element: <RequirePage page="page.documents"><CrmDocuments /></RequirePage> },
  { path: "/crm/import", element: <RequirePage page="page.import"><CrmImport /></RequirePage> },
  { path: "/crm/tradesheets", element: <RequirePage page="page.tradesheets"><CrmTradesheets /></RequirePage> },
  // The old addresses, kept so saved links still land (id and query string carried over)
  ...["/customers", "/customers/:id", "/invoices", "/invoices/:id", "/customer-orders", "/import", "/tradesheets"].map((path) => ({
    path,
    element: <LegacyRedirect />,
  })),
  // Rules hub (assistant offers, premium limits, alerts, checks): admins only; any rules API will enforce the same
  {
    path: "/rules",
    element: <RequirePage page="page.rules"><MovedToManage section="rules"><Rules /></MovedToManage></RequirePage>
  },
  // Knowledge Center — SOP library and reader, for every signed-in user (not admin-only)
  {
    path: "/knowledge",
    element: <RequirePage page="page.knowledge"><KnowledgeCenter /></RequirePage>
  },
  {
    path: "/knowledge/all",
    element: <RequirePage page="page.knowledge"><KnowledgeAll /></RequirePage>
  },
  {
    path: "/knowledge/business-central",
    element: <RequirePage page="page.knowledge"><KnowledgeBusinessCentral /></RequirePage>
  },
  {
    path: "/knowledge/articles/:slug",
    element: <RequirePage page="page.knowledge"><KnowledgeArticle /></RequirePage>
  },
  {
    path: "/demo",
    element: <RequirePage page="page.dashboard" capability="pricingWorkbook"><Dashboard /></RequirePage>
  },
  {
    path: "/dashboard-2",
    element: <RequireAdmin><Dashboard2 /></RequireAdmin>
  },

  // The rest of these are unused template pages; admin-only so nothing of them is reachable by anyone else.
  // Application Routes
  {
    path: "/mail",
    element: <RequireAdmin><Mail /></RequireAdmin>
  },
  {
    path: "/tasks",
    element: <RequireAdmin><Tasks /></RequireAdmin>
  },
  {
    path: "/chat",
    element: <RequireAdmin><Chat /></RequireAdmin>
  },
  {
    path: "/calendar",
    element: <RequireAdmin><Calendar /></RequireAdmin>
  },

  // Content Pages
  {
    path: "/users",
    element: <RequireAdmin><Users /></RequireAdmin>
  },
  {
    path: "/faqs",
    element: <RequireAdmin><FAQs /></RequireAdmin>
  },
  {
    path: "/pricing",
    element: <RequireAdmin><Pricing /></RequireAdmin>
  },

  // Authentication Routes
  {
    path: "/auth/sign-in",
    element: <SignIn />
  },
  {
    path: "/auth/accept-invite",
    element: <AcceptInvite />
  },
  {
    path: "/auth/sign-in-2",
    element: <SignIn2 />
  },
  {
    path: "/auth/sign-in-3",
    element: <SignIn3 />
  },
  {
    path: "/auth/sign-up",
    element: <SignUp />
  },
  {
    path: "/auth/sign-up-2",
    element: <SignUp2 />
  },
  {
    path: "/auth/sign-up-3",
    element: <SignUp3 />
  },
  {
    path: "/auth/forgot-password",
    element: <ForgotPassword />
  },
  {
    path: "/auth/forgot-password-2",
    element: <ForgotPassword2 />
  },
  {
    path: "/auth/forgot-password-3",
    element: <ForgotPassword3 />
  },

  // Error Pages
  {
    path: "/errors/unauthorized",
    element: <Unauthorized />
  },
  {
    path: "/errors/forbidden",
    element: <Forbidden />
  },
  {
    path: "/errors/not-found",
    element: <NotFound />
  },
  {
    path: "/errors/internal-server-error",
    element: <InternalServerError />
  },
  {
    path: "/errors/under-maintenance",
    element: <UnderMaintenance />
  },

  // Settings Routes
  {
    path: "/settings/user",
    element: features.redesign ? <Navigate to="/settings" replace /> : <UserSettings />
  },
  {
    path: "/settings/account",
    element: features.redesign ? <Navigate to="/settings" replace /> : <AccountSettings />
  },
  {
    path: "/settings/billing",
    element: features.redesign ? <Navigate to="/settings" replace /> : <BillingSettings />
  },
  {
    path: "/settings/appearance",
    element: features.redesign ? <Navigate to="/settings" replace /> : <AppearanceSettings />
  },
  {
    path: "/settings/notifications",
    element: features.redesign ? <Navigate to="/settings" replace /> : <NotificationSettings />
  },
  {
    path: "/settings/connections",
    element: features.redesign ? <Navigate to="/settings" replace /> : <ConnectionSettings />
  },

  // Catch-all route for 404
  {
    path: "*",
    element: <NotFound />
  }
]
