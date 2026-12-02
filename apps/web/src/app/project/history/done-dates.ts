/**
 * When each finished roadmap task was built, for the History tab. Worked out once from the merged pull requests (titles,
 * descriptions and their `Roadmap: 1.12 | task` lines) and the `done 2026-10-25` notes in docs/ROADMAP.md.
 *
 * A task is found by its section and a piece of its text (case and Markdown marks ignored), so rewording the rest of the
 * line does not lose it. Tasks with no entry here still get a date from a `done 2026-11-19` (or `live 2026-11-12`) note in
 * their own text, or from a parent task. To date a newly finished task, add a note to the task or a line here.
 *
 * PR #1 was the first pull request: tasks marked #1 were in place by then (some came with the initial import).
 */

export interface DonePullRequest {
    title: string
    /** When the PR merged into main, ISO. */
    merged: string
}

export const PULL_REQUESTS: Record<number, DonePullRequest> = {
    1: { title: "Pricing workbook auth, trade tools, portfolio builder", merged: "2026-09-13T15:09:56Z" },
    2: { title: "Add PR workflow, report-only audit, Dependabot and manual AI eval", merged: "2026-10-02T00:32:24Z" },
    6: { title: "Mark CI, branch protection and delivery gate done", merged: "2026-10-02T00:55:10Z" },
    7: { title: "Project Management page, shared market mode, API hardening and session refresh", merged: "2026-10-02T04:18:36Z" },
    9: { title: "Audit log, API infrastructure refactor, site plan and design specs", merged: "2026-10-06T15:59:02Z" },
    10: { title: "Site foundations: shared UI package and apps/site scaffold", merged: "2026-10-06T16:31:44Z" },
    27: { title: "Round melt payout down, fix non-bonded lookup in the assistant", merged: "2026-10-25T15:30:48Z" },
    30: { title: "Security, price-feed and test-coverage fixes from the roadmap sync", merged: "2026-10-25T17:27:03Z" },
    48: { title: "Add 1.20 roadmap tool inside the app", merged: "2026-11-01T13:15:12Z" },
    49: { title: "Sync status against master and the /project2 page (1.20 slice 1)", merged: "2026-11-01T13:37:00Z" },
    56: { title: "Pull master's roadmap into the app (1.20 slice 2)", merged: "2026-11-01T14:18:49Z" },
    67: { title: "Send app edits to GitHub as a pull request (1.20 slice 3)", merged: "2026-11-01T19:34:24Z" },
    109: { title: "Roadmap inbox (1.20 slice 4)", merged: "2026-11-05T20:03:06Z" },
    138: { title: "Business Central history import and serial trace", merged: "2026-11-12T14:58:23Z" },
    148: { title: "Easy Copy price choice and shared table style; fraction coin fix", merged: "2026-11-19T00:20:34Z" },
    164: { title: "Show when the prices were struck, with a freshness dot that follows the feed", merged: "2026-11-19T21:18:31Z" },
    204: { title: "Three-tab analytics, Ops in Admin and an Assistant page", merged: "2026-12-01T21:32:37Z" },
    208: { title: "Fit every chart to its card and add market metrics", merged: "2026-12-02T06:50:04Z" },
    209: { title: "One CRM page for customers, orders and invoices", merged: "2026-12-02T06:54:11Z" },
}

export interface DoneDate {
    /** Section ID as in the `## 0.12` heading. */
    section: string
    /** Text that appears in exactly one finished task of the section. */
    match: string
    pr: number
}

export const DONE_DATES: DoneDate[] = [
    // 0.1 Core pricing modules
    { section: "0.1", match: "ProductsModule", pr: 1 },
    { section: "0.1", match: "Full pricing for silver and platinum", pr: 1 },
    { section: "0.1", match: "Market modes: Weekend", pr: 1 },
    { section: "0.1", match: "Stale-price handling", pr: 1 },
    { section: "0.1", match: "/timeframe", pr: 1 },
    { section: "0.1", match: "findAllActive", pr: 1 },
    { section: "0.1", match: "circuit breaker around the metal-price", pr: 7 },
    { section: "0.1", match: "Central config validation", pr: 1 },
    // 0.2 Money correctness
    { section: "0.2", match: "Rounding guards float noise", pr: 27 },
    { section: "0.2", match: "Characterisation tests for the current rounding", pr: 30 },
    { section: "0.2", match: "One pricing engine", pr: 30 },
    { section: "0.2", match: "Prisma Decimal", pr: 1 },
    { section: "0.2", match: "Test coverage: calcSellPrice", pr: 1 },
    // 0.3 Data freshness and feed resilience
    { section: "0.3", match: "Per-metal \"last updated\"", pr: 1 },
    { section: "0.3", match: "Staleness threshold banner", pr: 1 },
    { section: "0.3", match: "Fresh / stale / failed state", pr: 1 },
    { section: "0.3", match: "Countdown to next scheduled fetch", pr: 1 },
    { section: "0.3", match: "\"Stale since HH:MM\" badge", pr: 1 },
    { section: "0.3", match: "Admin cron control", pr: 1 },
    { section: "0.3", match: "Admin error log", pr: 1 },
    { section: "0.3", match: "Distinct toast on fetch failure", pr: 1 },
    { section: "0.3", match: "serving last-known-good", pr: 164 },
    { section: "0.3", match: "Retry button per failed metal", pr: 164 },
    { section: "0.3", match: "Spot polling", pr: 164 },
    { section: "0.3", match: "price's own market time", pr: 164 },
    { section: "0.3", match: "Price cron every 5 minutes", pr: 164 },
    { section: "0.3", match: "missing or future timestamp", pr: 164 },
    { section: "0.3", match: "Before Easy Copy or Message customer", pr: 148 },
    // 0.4 Table and UX polish
    { section: "0.4", match: "Keyboard shortcuts", pr: 1 },
    { section: "0.4", match: "Table filters and column customization", pr: 1 },
    { section: "0.4", match: "Column sorting", pr: 1 },
    { section: "0.4", match: "Product visibility toggle", pr: 1 },
    // 0.5 Copy and message output
    { section: "0.5", match: "HTML for Outlook", pr: 1 },
    // 0.6 Security baseline
    { section: "0.6", match: "Roles in DB", pr: 1 },
    { section: "0.6", match: "Every route guarded server-side", pr: 7 },
    { section: "0.6", match: "Tight limit on POST /auth/login", pr: 7 },
    { section: "0.6", match: "A modest global limit", pr: 7 },
    { section: "0.6", match: "CORS from FRONTEND_URL", pr: 1 },
    { section: "0.6", match: "Helmet security headers", pr: 7 },
    { section: "0.6", match: "Remove committed credentials", pr: 30 },
    { section: "0.6", match: "Transactional, persistent audit log", pr: 9 },
    { section: "0.6", match: "Unused template routes are public", pr: 30 },
    { section: "0.6", match: "Close the audit gaps", pr: 30 },
    { section: "0.6", match: "Raise the admin-created password minimum", pr: 30 },
    // 0.7 Reliability and scalability baseline
    { section: "0.7", match: "Pino structured logging", pr: 1 },
    { section: "0.7", match: "@nestjs/terminus", pr: 1 },
    // 0.9 Health and monitoring panel
    { section: "0.9", match: "FetchLog", pr: 1 },
    { section: "0.9", match: "Metrics widget", pr: 1 },
    // 0.10 Testing, CI and docs
    { section: "0.10", match: "CI on every PR", pr: 2 },
    { section: "0.10", match: "Branch protection on main", pr: 6 },
    { section: "0.10", match: "Delivery gate", pr: 6 },
    { section: "0.10", match: "pnpm audit / Dependabot", pr: 2 },
    { section: "0.10", match: "Web lint cannot run", pr: 30 },
    { section: "0.10", match: "Fix stale statements in docs", pr: 30 },
    // 0.11 Spot isolation, rounding and shared market mode
    { section: "0.11", match: "One staleness limit", pr: 7 },
    { section: "0.11", match: "Offered prices round in the dealer's favour", pr: 7 },
    { section: "0.11", match: "Tool spots: Trade, Melt and Portfolio", pr: 7 },
    { section: "0.11", match: "AI assistant staff note", pr: 7 },
    { section: "0.11", match: "Market mode held on the server", pr: 7 },
    // 0.12 Defects, hardening and validation
    { section: "0.12", match: "Dead /auth/refresh call", pr: 7 },
    { section: "0.12", match: "One tokenStore", pr: 7 },
    { section: "0.12", match: "Remove the CSRF-cookie sniffing", pr: 7 },
    { section: "0.12", match: "Markdown renderer escapes HTML", pr: 7 },
    { section: "0.12", match: "at class level for admin-only controllers", pr: 7 },
    { section: "0.12", match: "Extend route-auth.spec.ts", pr: 7 },
    { section: "0.12", match: "Shared Zod query schemas", pr: 7 },
    { section: "0.12", match: "Web number inputs", pr: 9 },
    { section: "0.12", match: "unknown table → 404", pr: 9 },
    { section: "0.12", match: "Duplicate vendor timestamp", pr: 30 },
    // 1.1 Desk tools (the Portfolio Builder came with the first PR; the task was ticked on 2026-11-20)
    { section: "1.1", match: "Budget solver", pr: 1 },
    // 1.2 Admin and management controls
    { section: "1.2", match: "Project Management page", pr: 7 },
    // 1.4 Knowledge Center (the SOP importer and approval flow were in use before the SOP PRs of 2026-10-07)
    { section: "1.4", match: "KbDocument", pr: 1 },
    { section: "1.4", match: "Markdown importer with frontmatter", pr: 1 },
    { section: "1.4", match: "Side-menu entry + search", pr: 1 },
    { section: "1.4", match: "draft → approved workflow", pr: 1 },
    { section: "1.4", match: "6-month SOP review reminders", pr: 1 },
    // 1.5 Internal AI agent
    { section: "1.5", match: "AiModule", pr: 1 },
    { section: "1.5", match: "cached system prompt", pr: 1 },
    { section: "1.5", match: "Per-user daily quota", pr: 1 },
    // 1.20 Roadmap tool inside the app
    { section: "1.20", match: "Slice 0", pr: 48 },
    { section: "1.20", match: "Slice 1", pr: 49 },
    { section: "1.20", match: "Slice 2", pr: 56 },
    { section: "1.20", match: "Slice 3", pr: 67 },
    { section: "1.20", match: "Slice 4", pr: 109 },
    // 1.21 Serial trace
    { section: "1.21", match: "Slice 1: BC history import", pr: 138 },
    // 1.22 Redesign v10
    { section: "1.22", match: "Analytics page: three tabs", pr: 204 },
    { section: "1.22", match: "Analytics charts fit their cards", pr: 208 },
    { section: "1.22", match: "CRM page", pr: 209 },
    // 2.0 Prerequisites
    { section: "2.0", match: "Monorepo split agreed", pr: 10 },
]
