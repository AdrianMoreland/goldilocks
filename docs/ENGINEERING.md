# Engineering Guide

Project guide for anyone working in this repository - code organization, conventions, security practices, and the current deployment setup. Adapted from a general best-practices guide to match what this project actually is and actually uses; where the two disagree, this file wins.

---

## 1. What this project is

**Merrion Gold Pricing Workbook** - an internal pricing/trading dashboard for an Irish bullion dealer, ported from a Google Apps Script tool the business used previously. It shows live metal spot prices, a per-product pricing table (premiums/discounts/VAT), a trade calculator, a portfolio builder, tax reference calculators, and an admin-gated pricing editor.

**⚠️ Scope rule - read this first:** `apps/web` was bootstrapped from a generic shadcn-store admin dashboard template. Only the **`/dashboard`** route (`apps/web/src/app/dashboard/**`), the **Knowledge Center** (`/knowledge`, `apps/web/src/app/knowledge/**`) and the admin-only **Admin Console** (`/admin`, `apps/web/src/app/admin/**`) and **Project Management** page (`/project`, `apps/web/src/app/project/**`) are this project. Every other page under `apps/web/src/app/*` (mail, tasks, chat, calendar, users, FAQs, pricing, all the `/auth/sign-in-2`/`-3` variants, `/dashboard-2`, the old `apps/web/src/admin/` scaffold, etc.) is unused template filler. **Do not read, "fix", or refactor those pages unless the user explicitly asks about one by name.** Assume the real product is Dashboard + everything it renders (header, cards, chart, product table, the right-hand Pricing Tools panel, and the auth pages that actually gate it: `/auth/sign-in`).

---

## 2. Tech stack

pnpm workspace monorepo, orchestrated with Turborepo (`turbo.json`, root scripts `pnpm dev` / `pnpm build` / `pnpm check-types`).

| Package | Stack |
|---|---|
| `apps/api` | NestJS 11, Prisma 7 (Postgres via Supabase), Redis (cache-aside), `nestjs-zod` for DTOs, Supabase Auth |
| `apps/web` | React + **Vite** (not Next.js, despite the `app/` folder naming), React Router, TanStack Query + TanStack Table, shadcn/ui + Radix, Tailwind CSS v4 |
| `packages/shared-types` | Zod schemas + pure pricing math, built with `tsup` |
| `apps/site` | The public website (roadmap 2.1): React Router v7 framework mode on Vite, prerendered to static HTML, Tailwind CSS v4. Plan: `docs/SITE-PLAN.md`; decision: `docs/adr/0002-public-site-is-a-prerendered-app-with-shared-ui-package.md` |
| `packages/ui` | shadcn primitives shared by `apps/web` and `apps/site` (no theme inside; each app sets its own CSS variables) |
| `packages/typescript-config` | Shared `tsconfig` bases |

**`shared-types` is consumed from `dist/`, not `src/`.** Any change there requires `pnpm --filter @goldilocks/shared-types build` before the API or web app will see it. If the API is running with `--watch`, it will not pick up a new `dist/` on its own - it needs a manual restart (webpack doesn't watch `node_modules`).

**`packages/ui` is consumed from `src/`** (the package exports its `.tsx` files), so there is no build step. Each app that uses it must scan it for Tailwind classes with `@source "../../../packages/ui/src";` in its CSS (without it, classes used only inside the package are missing from the build). `apps/web/src/components/ui/<name>.tsx` re-exports the moved primitives, so existing `@/components/ui/...` imports keep working; add new shared primitives to the package and re-export them the same way.

---

## 3. Code organization

The backend already follows feature-based structure - keep it that way:

```
apps/api/src/
├── infrastructure/   # ports and adapters for outside systems: prisma, redis, supabase, github, metal-price-api (circuit breaker), llm
└── modules/
    ├── auth/
    │   ├── auth-provider.port.ts       # interface - see §6
    │   ├── providers/supabase-auth.provider.ts
    │   ├── auth.controller.ts
    │   ├── auth.service.ts
    │   └── auth.module.ts
    ├── products/
    ├── trade/
    ├── portfolio/
    ├── metals/
    ├── market-data/
    ├── market-mode/       # shared Weekend / Volatile / Shortage state
    ├── news/              # market news headlines from fixed RSS addresses, kept in memory (no table)
    ├── branches/
    ├── customer-orders/
    ├── stocktake/
    ├── tradesheet-import/
    ├── roadmap/           # the roadmap read from the private state repository (scope files), and the note queue
    ├── audit-log/         # transactional Postgres audit trail
    ├── request-metrics/   # Redis hourly buckets behind the admin request/login history
    ├── error-log/
    ├── admin/             # /admin console: health (Terminus), pino log buffer, endpoint catalogue, DB browser
    ├── knowledge/         # SOPs (roadmap 1.4) - source files in docs/sops/, loaded with `pnpm --filter api kb:import`
    └── ai/                # internal assistant (roadmap 1.5) - plan in docs/AI-AGENT-PLAN.md; model behind infrastructure/llm (LlmPort)
```

`pnpm --filter api ai:eval` runs the golden questions (`modules/ai/eval`) through the real model; it spends a few cents, so it is opt-in. The assistant's live lookups live in `modules/ai/tools/` (one class per tool, listed under the `AI_TOOLS` token); they read prices through `MarketDataService.getPricedCatalogue()`, never the providers directly (§2 boundary).

The Knowledge Center's parsing rules (frontmatter, section anchors, `[[slug#section]]` links, `[TODO: …]` detection, search) are pure functions in `packages/shared-types/src/kb-*.ts`, used by the importer and the web reader alike. The SOP file format is specified in `docs/sops/00-README.md`; SOP content is the owners' to edit - don't rewrite it.

How a procedure page is laid out is decided the same way: `kb-layout.ts` turns an SOP section's Markdown into render blocks (steps rail, form table, mini flow, checklist, STOP card, right/wrong) by heuristics, with no change to the SOP files. `kb-guide.ts` holds the home-page swimlane, the Business Central hub and the flow bars; its test checks every link against the real SOP headings, so renaming a heading fails a test.

Frontend dashboard code mirrors this under `apps/web/src/app/dashboard/components/<feature>/` (`pricing-tools/`, `table/`), with cross-cutting state in `apps/web/src/app/dashboard/context/` (pricing tools panel state, pricing-settings/market-mode state) and `apps/web/src/contexts/` (app-wide: auth, theme, sidebar).

### Naming

- Files: kebab-case with a descriptive suffix - `auth.service.ts`, `jwt-auth.guard.ts`, `use-trade-tools.hook.ts`, `product-columns.tsx`.
- Classes / React components: PascalCase - `AuthService`, `JwtAuthGuard`, `TradeTab`.
- Variables/functions: camelCase. Constants that are truly fixed: `UPPER_SNAKE_CASE` (`GRAMS_PER_TROY_OUNCE`, `PORTFOLIO_MAX_QTY`).

---

## 4. Validation - Zod, not class-validator

This project uses **`nestjs-zod`**, not `class-validator`/`class-transformer`. Every schema lives in `packages/shared-types` (one Zod schema, shared by both apps and the DTO layer) - don't introduce `class-validator` decorators or a parallel validation system.

```ts
// packages/shared-types/src/trade.schema.ts
export const TradeCartRequestSchema = z.object({
  metalType: MetalTypeEnum,
  transactionType: TradeTransactionTypeEnum,
  customSpot: z.number().positive().optional(),
  items: z.array(TradeCartItemSchema),
});
export type TradeCartRequest = z.infer<typeof TradeCartRequestSchema>;
```

```ts
// apps/api/src/common/dto/dtos.ts - one place, wraps every schema as a NestJS DTO
export class TradeCartRequestDto extends createDto(TradeCartRequestSchema, 'TradeCartRequestDto') {}
```

`main.ts` registers `app.useGlobalPipes(new ZodValidationPipe())` globally - a `@Body() body: SomeDto` parameter is validated automatically. Route params are **not** covered by this pipe - always add `ParseIntPipe` explicitly for numeric path params (`@Param('id', ParseIntPipe) id: number`). Forgetting this was a real bug found in this codebase: an unparsed string `id` reached Prisma's `Int` field and threw, surfacing only as a generic 500.

---

## 5. Error handling

Same as any NestJS app - throw specific built-in exceptions, never a bare `Error`:

```ts
if (!product) throw new NotFoundException(`Product ${id} not found.`);
if (!isAdmin) throw new ForbiddenException('Insufficient permissions');
```

Validate business rules in the **service** layer, not the controller (see `TradeService.calculateCart`'s percent validation, `PortfolioService.buildPortfolio`'s empty-catalogue checks).

Auth failures use one generic message regardless of cause (already implemented in `AuthService`/`SupabaseAuthProvider`): `"Invalid email or password"` for bad login, `"This account is not set up for this application."` for a valid Supabase identity with no matching local `User` row - never leak which one it was.

---

## 6. Auth architecture - provider-agnostic by design

There is no OAuth and no public self-registration. This is a closed internal tool with a small, known set of staff accounts, provisioned once via `apps/api/prisma/provision-users.ts` (creates the Supabase Auth identity + a matching Prisma `User` row with the **same id**).

The identity provider is deliberately abstracted so it can be swapped later without touching call sites:

```ts
// apps/api/src/modules/auth/auth-provider.port.ts
export interface AuthProviderPort {
  signInWithPassword(email: string, password: string): Promise<AuthSession>;
  verifyToken(token: string): Promise<AuthIdentity>;
}
export const AUTH_PROVIDER = Symbol('AUTH_PROVIDER');
```

`AuthService` only ever depends on `AUTH_PROVIDER` (`@Inject(AUTH_PROVIDER)`), never on Supabase directly. `SupabaseAuthProvider` is the current implementation (`apps/api/src/modules/auth/providers/supabase-auth.provider.ts`), bound in `auth.module.ts`:

```ts
{ provide: AUTH_PROVIDER, useClass: SupabaseAuthProvider }
```

**To replace the provider later:** write one new class implementing `AuthProviderPort`, change that one binding. Nothing else - not the guards, not the frontend - needs to know.

On the frontend, the same rule holds one level up: `apps/web/src/contexts/auth-context.tsx` calls only this app's own `/auth/login` + `/auth/me`, never Supabase directly. `@supabase/supabase-js` is not and should not become a frontend dependency.

### Role/admin gating

`User.role` (`ADMIN | MANAGER | SALES | ACCOUNTING | AUDITOR`) and `User.admin` (boolean) live on the Prisma `users` table - **not** in a Supabase `profiles` table (an earlier draft of `RolesGuard` assumed one existed; it didn't, and every admin route was silently forbidden until that was fixed). `JwtAuthGuard` attaches the full Prisma `User` row to `request.user`; `RolesGuard` + `@Roles('admin')` check `request.user.admin` directly.

**The server-side guard is the actual security boundary.** The dashboard's admin-mode toggle (shield icon, only rendered for `isAdmin` users) is a UI convenience for *discoverability* - hiding the "⋮" edit menu for non-admins - not the enforcement. A non-admin hitting the endpoint directly gets a real `403`, verified in this codebase via `curl`, not assumed.

### Page permissions and "view as"

Each page an admin can hand to a role has a `page.*` key in `PERMISSION_KEYS` (`packages/shared-types/src/permissions.ts`). Roles & permissions switches the key per role (stored in `role_permissions`); a person's own overrides still apply on top, and the admin flag holds every key. A controller marks itself with `@RequiresPermission('page.x')`; the class's key and a route's own key must both be held. A new page starts admin-only: add the key, leave it out of `DEFAULT_ROLE_PERMISSIONS` and the seed migration, and an admin switches it on when it is ready. The admin console and the roadmap are never in the matrix; they stay `@Roles('admin')`.

An admin can see the app as another role without signing in again: the web app sends `X-View-As` (see `view-as.ts` in shared-types) and `JwtAuthGuard` honours it only for a real admin, treating that request as a non-admin of that role and region. Every guard then applies for real, so admin-only writes are refused while viewing as someone else.

### Input bounds

- **Body size.** Every route takes at most 1mb of JSON. Only the spreadsheet import routes (tradesheet, workbook, BC, customer orders, stock sheet baseline, stocktake paste imports) take up to 10mb; they are listed in `IMPORT_BODY_ROUTES` in `apps/api/src/common/http/body-limits.ts`. A bigger body gets a 413. Add a route to that list only when a legitimate request is larger than 1mb, and keep a row or length cap in its schema.
- **String length.** Every `z.string()` in a request schema in `packages/shared-types` needs a `.max()`: ids and keys 64-128, names and titles 200, short text 500-2000, long text 20000, email 254, password 128 (the login password keeps its minimum). Pick the smallest cap real data fits. Response-only schemas are left uncapped so existing data never fails to parse in the browser.
- After changing a schema, rebuild `packages/shared-types/dist` (`pnpm --filter @goldilocks/shared-types build`) and commit it.

### Secrets

- Never expose `password` on a `User` - it's stored as an empty string anyway (Supabase owns the real credential); select it out of any response that isn't strictly internal.
- `.env` is gitignored by the root `.gitignore` (`.env`, `.env.*`, with `.env.example` kept) - never commit one. If you add secrets in a new place, check they're covered.
- Supabase now issues two key formats - legacy JWT-style anon/service-role keys, and the newer `sb_publishable_...` / `sb_secret_...` pair. This project uses the new format (`SUPABASE_KEY` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` in `apps/api/.env`). If a Supabase call fails with "Invalid API key," check for a literal placeholder value before assuming code is broken - that was the actual cause once already.

---

## 7. Database (Prisma)

- **Currency and weight fields are `Decimal`, never `Float`** - already correct throughout `schema.prisma` (`spreadBuy`, `spreadSell`, `vatRate`, `weight` are all `@db.Decimal(...)`). Keep it that way for any new numeric pricing field.
- Indexes already exist where they matter: `Product` has `@@index([metalType])`, `@@index([metalType, stock])`, `@@index([sku])`. Add an index when a new query filters/sorts by a field at any real scale.
- Pagination is **not** implemented anywhere and isn't needed yet - the product catalogue is ~150 rows. Revisit if that changes materially.
- Prefer `Promise.all` for independent reads (see `TradeService.getBootstrap`, which fetches spot price and products in parallel).
- **Row-level security is on for every public table** (migration `20261218130000_enable_rls_all_tables`, no policies: deny-all for Supabase's `anon`/`authenticated` roles; the API connects as `postgres`, which bypasses it). A new table must `ENABLE ROW LEVEL SECURITY` in its own migration; `src/prisma-rls.guard.spec.ts` fails the build if it does not.
- Old rows are pruned by `RetentionService` (daily 03:15): `fetch_attempts` 60 days, read `notifications` 90 days after reading; `audit_log` is kept unless `RETENTION_AUDIT_LOG_DAYS` is set.
- Two connection strings are configured on purpose: `DATABASE_URL` (pooled, port 6543, for normal queries) and `DIRECT_URL` (port 5432, for migrations). Don't collapse them to one.

---

## 8. Caching

Redis caching is already implemented via a shared base class, not ad hoc - new cacheable resources should follow the same pattern rather than reinventing it:

```ts
// apps/api/src/common/cache/cache-aside-store.base.ts
export abstract class CacheAsideStore<TKey, TValue> {
  protected abstract cacheKey(key: TKey): string;
  protected abstract fetchFromSource(key: TKey): Promise<TValue>;
  // get() = cache hit or fetch+populate; callers never see the cache directly
}
```

Existing consumers: `ProductCacheStore` (5-minute TTL on the full product list), `SpotPriceCacheStore`, `HistoricSpotCacheStore` (6-hour Redis TTL plus a 10-minute in-process copy of the thinned five-year series; every write to `historic_spot_prices` must call `invalidate()`, and the admin DB browser drops `historic-spot:all` on edits). **A write that bypasses the API (a raw Prisma script, a direct DB edit) does not invalidate this cache** - the product list can look stale for up to 5 minutes after such a write. If you ever seed/update products directly against the database, either wait out the TTL or clear the `products:all` Redis key manually.

---

## 9. Frontend conventions

- Server state lives in TanStack Query (`useQuery`/`useMutation`), never duplicated into `useState`. Query keys are centralized in `apps/web/src/lib/query-keys.ts`.
- Cross-cutting UI state (which pricing-tools tab is open, admin mode, selected metal) lives in React Context, not prop-drilled - see `pricing-tools-context.tsx`, `pricing-settings-context.tsx`, `auth-context.tsx`.
- API calls are grouped per resource in `apps/web/src/api/*.api.ts`, each exposing a `useXApi()` hook built on the shared `useApiClient()` (which validates every response against the resource's Zod schema from `shared-types`).
- After any admin write that should be reflected immediately, invalidate the relevant query (`queryClient.invalidateQueries({ queryKey: queryKeys.marketData.all })`) rather than trusting a stale cache to expire on its own.
- Tailwind v4: prefer standard spacing utilities (`top-14`) over the `top-(--css-var)` parenthesis shorthand for positional properties - the latter has produced wrong computed values in this codebase for no clear reason. When something needs to track the real viewport (a chart height, a side panel width) prefer a CSS `clamp()`/`min()` expression over a fixed pixel value, so it degrades instead of breaking on an unusually small or large window.

---

## 10. Testing

**Current state: the API has a Jest suite (`pnpm --filter api exec jest`, ~660 tests) and `packages/shared-types` has specs for the pricing math and the Knowledge Center parsers. The web app has no tests yet.** Run the suite before claiming a backend change works, and don't claim something is "tested" unless a test covers it. The patterns below are the target for new logic.

```ts
describe('TradeService', () => {
  describe('calculateCart', () => {
    it('computes a line total from spot, weight, and premium', async () => { /* Arrange/Act/Assert */ });
    it('rejects a negative discount', async () => {
      await expect(service.calculateCart(badDto)).rejects.toThrow(BadRequestException);
    });
  });
});
```

Mock `PrismaService` at the provider boundary, not deeper:

```ts
const mockPrisma = { product: { findMany: jest.fn(), update: jest.fn() } };
const module = await Test.createTestingModule({
  providers: [ProductsService, { provide: PrismaService, useValue: mockPrisma }],
}).compile();
```

When a real suite exists, aim for: critical pricing math (`pricing-math.ts`, `portfolio-builder-math.ts`) at or near 100%, service-layer business logic ~80%, controllers as thin pass-throughs need the least direct coverage.

---

## 11. Git workflow

**Conventional Commits**, adopted from this point forward (the repo's only prior commit predates this convention - don't rewrite it):

```
feat(trade): add melt calculator category presets
fix(products): parse :id as an integer before the Prisma lookup
docs(readme): document the pricing-sheet sync script
refactor(auth): extract AuthProviderPort so Supabase is swappable
```

Branches: `feature/<name>`, `fix/<name>`, `docs/<name>`, off `main` (this repo's default branch).

Prefer atomic commits - one logical change per commit - over one large "fixed stuff" commit. Commit only when asked.

---

## 12. Documentation standards

- Comment the **why**, never the **what** - identifiers should already say what the code does. A comment earns its place by explaining a non-obvious constraint, a workaround, or a decision that would otherwise look arbitrary (see `pricing-settings-context.tsx`'s comment on why Shortage mode moves the discount in the *opposite* direction from Weekend/Volatile - that's a business rule from the source spreadsheet, not obvious from the code alone).
- Swagger is already live at `/docs` (and `/docs-json`) - `ApiTags`/`ApiOperation`/`ApiBearerAuth` are already used on most controllers; keep adding them to new admin/auth endpoints.

---

## 13. Deployment - current setup

Moved to [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) (Railway services, environment variables, the CORS note). Read it before any deploy, env-var or hosting change.

## 14. Future hardening

Moved to [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) (Sentry, versioning, secrets manager; Helmet, rate limiting and `/health` are already in place).

---

## 15. Notable pattern worth reusing: DI + strategy pattern

`AuthProviderPort` (§6) is the cleanest example in this codebase of NestJS dependency injection used for its actual purpose - decoupling a concrete integration (Supabase) from the code that depends on it, via an interface + a DI token:

```ts
export const AUTH_PROVIDER = Symbol('AUTH_PROVIDER');

@Injectable()
export class AuthService {
  constructor(@Inject(AUTH_PROVIDER) private readonly authProvider: AuthProviderPort) {}
}

// auth.module.ts
{ provide: AUTH_PROVIDER, useClass: SupabaseAuthProvider }
```

Reach for this shape again anywhere a third-party integration (a metals price API, a payment provider, a notification service) needs to be swappable without a rewrite - not for every dependency, just the ones with a real chance of changing.

---

## 16. Operational notes learned the hard way

- **After editing `packages/shared-types`**, run `pnpm --filter @goldilocks/shared-types build` - consumers read `dist/`, not `src/`. A running `--watch` API process needs a manual restart to see the new `dist/`.
- **A raw script against Prisma bypasses the Redis cache** (§8) - the dashboard can show stale data for up to 5 minutes after a direct DB write until the TTL expires, or until the key is cleared manually.
- **Numeric route params need `ParseIntPipe` explicitly** - the global Zod pipe validates `@Body()`, not `@Param()`. This caused a real, silent 500 on the product-pricing-update endpoint.
- **Rate limiting is Redis-backed** (`RedisThrottlerStorage`, keys `throttle:*`): limits are shared across API instances and survive restarts. If Redis errors, counting falls back to per-instance memory - requests are never failed with a 500 by the limiter. `REDIS_URL` stays required.
- **Tailwind's `top-(--css-var)` shorthand has misbehaved** for positional properties in this codebase (resolved to the wrong value for no clear reason) - prefer a plain utility class or a `clamp()`/`min()` expression instead.

---

## 17. Roadmap - planning lives in the private state repo

The roadmap is not in this repository. Its source of truth is the private state repository (`roadmaps/goldilocks/`: `features.md`, `fixes.md`, `ops.md`, `decisions.md`, generated `NOW.md`). Items have IDs `F-` (features), `B-` (fixes), `O-` (ops) and `D-` (decisions). The `/project` page reads them through the API (`ROADMAP_STATE_TOKEN`); the app only reads, it never writes the roadmap.

- **When the user asks "what's next", or proposes a feature,** ask for `NOW.md` (or the item by ID, e.g. `F-12`), state its priority, `after:` dependencies and flags, and flag if it skips an unmet dependency. Do not look for a roadmap in this repo.
- **Respect the ground rules:** Business Central is the system of record (no invoicing/CRM module in Goldilocks; formal quotes/orders are written to BC via its API); money uses `decimal.js`/`Decimal`; shared pricing logic lives in `packages/shared-types`; AI/market output is labelled and never predictive.
- **Scope rule (§1) still applies:** roadmap items refer to the `/dashboard` product and the API, not the unused template pages.
- **Statuses can lag the repo.** Verify in code before saying an item is done or missing. Name the IDs a PR finishes in its `Roadmap:` line; the tick itself is made in the private roadmap from the laptop, never by editing a file here.
- New ideas go to the intake queue, not into a file in this repo. Do not reorder or re-prioritise without the user's say-so.
