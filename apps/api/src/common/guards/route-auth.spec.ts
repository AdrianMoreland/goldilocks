import {
    Controller,
    Get,
    INestApplication,
    RequestMethod,
    Type,
} from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import request from 'supertest';
import { ZodValidationPipe } from 'nestjs-zod';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { CapabilityGuard } from './capability.guard';
import { PermissionGuard } from './permission.guard';
import { PeopleController } from '../../modules/people/people.controller';
import { SettingsController } from '../../modules/settings/settings.controller';
import { SettingsService } from '../../modules/settings/settings.service';
import { MessageTemplatesController } from '../../modules/message-templates/message-templates.controller';
import { RulesController } from '../../modules/rules/rules.controller';
import { RulesService } from '../../modules/rules/rules.service';
import { NewsController } from '../../modules/news/news.controller';
import { NewsService } from '../../modules/news/news.service';
import { MorningBriefController } from '../../modules/morning-brief/morning-brief.controller';
import { MorningBriefService } from '../../modules/morning-brief/morning-brief.service';
import { NotebookController } from '../../modules/notebook/notebook.controller';
import { NotebookLinksController } from '../../modules/notebook/notebook-links.controller';
import { NotebookService } from '../../modules/notebook/notebook.service';
import { SessionsService } from '../../modules/settings/sessions.service';
import { NotificationsService } from '../../modules/settings/notifications.service';
import { PeopleService } from '../../modules/people/people.service';
import { AnalyticsController } from '../../modules/analytics/analytics.controller';
import { AnalyticsService } from '../../modules/analytics/analytics.service';
import { HeldCutoffService } from '../../modules/analytics/held-cutoff.service';
import { CompetitorNotesController } from '../../modules/analytics/competitor-notes.controller';
import { ManagementFiguresController } from '../../modules/analytics/management-figures.controller';
import { ManagementFiguresService } from '../../modules/analytics/management-figures.service';
import { PriceHistoryController } from '../../modules/analytics/price-history.controller';
import { PriceHistoryService } from '../../modules/analytics/price-history.service';
import { MarketEventsController } from '../../modules/analytics/market-events.controller';
import { MarketEventsService } from '../../modules/analytics/market-events.service';
import { IntradaySpotService } from '../../modules/market-data/intraday-spot.service';
import {
    DEFAULT_ROLE_PERMISSIONS,
    effectivePermissions,
    type PermissionOverrideRow,
    type PermissionRole,
} from '@goldilocks/shared-types';
import { PermissionsController } from '../../modules/permissions/permissions.controller';
import { PermissionsService } from '../../modules/permissions/permissions.service';
import { ReplyStyleService } from '../../modules/ai/reply-style.service';
import { QuestionLogService } from '../../modules/ai/question-log.service';
import { AppController } from '../../app.controller';
import { AdminController } from '../../modules/admin/admin.controller';
import { HealthCheckController } from '../../modules/admin/health-check.controller';
import { HealthCheckService } from '../../modules/admin/health-check.service';
import { AdminOverviewService } from '../../modules/admin/admin-overview.service';
import { ApiCatalogueService } from '../../modules/admin/api-catalogue.service';
import { AuditLogService } from '../../modules/audit-log/audit-log.service';
import { AppLogsService } from '../../modules/admin/app-logs.service';
import { DbBrowserService } from '../../modules/admin/db-browser.service';
import { DbRowWriterService } from '../../modules/admin/db-row-writer.service';
import { RequestMetricsService } from '../../modules/request-metrics/request-metrics.service';
import { AppService } from '../../app.service';
import { AuthController } from '../../modules/auth/auth.controller';
import { AuthService } from '../../modules/auth/auth.service';
import { BranchesController } from '../../modules/branches/branches.controller';
import { BranchesService } from '../../modules/branches/branches.service';
import { ErrorLogController } from '../../modules/error-log/error-log.controller';
import { ErrorLogService } from '../../modules/error-log/error-log.service';
import { AiController } from '../../modules/ai/ai.controller';
import { UnansweredReportController } from '../../modules/ai/unanswered-report.controller';
import { AskService } from '../../modules/ai/ask.service';
import { AskStreamResponder } from '../../modules/ai/ask-stream.responder';
import { KnowledgeController } from '../../modules/knowledge/knowledge.controller';
import { KnowledgeService } from '../../modules/knowledge/knowledge.service';
import { MarketModeController } from '../../modules/market-mode/market-mode.controller';
import { MarketModeService } from '../../modules/market-mode/market-mode.service';
import { RoadmapController } from '../../modules/roadmap/roadmap.controller';
import { RoadmapScopeService } from '../../modules/roadmap/roadmap-scope.service';
import { RoadmapQueueTokenController } from '../../modules/roadmap/roadmap-queue-token.controller';
import { RoadmapQueueService } from '../../modules/roadmap/roadmap-queue.service';
import { ROADMAP_WRITER } from '../../modules/roadmap/roadmap-writer';
import { ConfigService } from '@nestjs/config';
import { MarketDataController } from '../../modules/market-data/market-data.controller';
import { MarketDataService } from '../../modules/market-data/market-data.service';
import { FetchAttemptService } from '../../modules/metals/fetch-attempt.service';
import { MetalsController } from '../../modules/metals/metals.controller';
import { MetalsCron } from '../../modules/metals/metals.cron';
import { MetalsProvider } from '../../modules/metals/metals.provider';
import { PortfolioController } from '../../modules/portfolio/portfolio.controller';
import { PortfolioService } from '../../modules/portfolio/portfolio.service';
import { ProductsController } from '../../modules/products/products.controller';
import { ProductsService } from '../../modules/products/products.service';
import { TradeController } from '../../modules/trade/trade.controller';
import { TradeService } from '../../modules/trade/trade.service';
import { ActivityController } from '../../modules/activity/activity.controller';
import { AdminActivityController } from '../../modules/activity/activity.controller';
import { BcAwaitingController } from '../../modules/imports/imports.controller';
import { BcHistoryController } from '../../modules/imports/imports.controller';
import { CollectionsController } from '../../modules/orders/collections.controller';
import { CustomerOrdersController } from '../../modules/customer-orders/customer-orders.controller';
import { CustomersController } from '../../modules/customer-records/customer-records.controller';
import { DocumentsController } from '../../modules/documents/documents.controller';
import {
    BcFollowUpsController,
    InvoiceCorrectionsController,
} from '../../modules/documents/invoice-corrections.controller';
import { HandoverController } from '../../modules/orders/orders.controller';
import { ImportsController } from '../../modules/imports/imports.controller';
import { InventoryController } from '../../modules/inventory/inventory.controller';
import { InvoicesController } from '../../modules/customer-records/customer-records.controller';
import { ItemTraceController } from '../../modules/imports/imports.controller';
import { LiveStockController } from '../../modules/live-stock/live-stock.controller';
import { OrdersController } from '../../modules/orders/orders.controller';
import { PublicCatalogController } from '../../modules/public-catalog/public-catalog.controller';
import { PublicPriceHistoryController } from '../../modules/public-catalog/public-price-history.controller';
import { OrderRequestsStaffController } from '../../modules/order-requests/order-requests-staff.controller';
import { OrderRequestsController } from '../../modules/order-requests/order-requests.controller';
import { OrderRequestsService } from '../../modules/order-requests/order-requests.service';
import { ReviewController } from '../../modules/review/review.controller';
import { SheetApplyController } from '../../modules/live-stock/sheet-apply.controller';
import { SheetTasksController } from '../../modules/orders/orders.controller';
import { StocktakeController } from '../../modules/stocktake/stocktake.controller';
import { StocktakePhysicalController } from '../../modules/stocktake/stocktake-physical.controller';
import { TradesheetImportController } from '../../modules/tradesheet-import/tradesheet-import.controller';

import { PriceAlertsController } from '../../modules/price-alerts/price-alerts.controller';
import { PriceAlertsService } from '../../modules/price-alerts/price-alerts.service';

const CONTROLLERS: Type<unknown>[] = [
    PriceAlertsController,
    MessageTemplatesController,
    RulesController,
    NewsController,
    MorningBriefController,
    NotebookController,
    NotebookLinksController,
    AppController,
    AdminController,
    HealthCheckController,
    AnalyticsController,
    ManagementFiguresController,
    PriceHistoryController,
    CompetitorNotesController,
    MarketEventsController,
    AuthController,
    BranchesController,
    ErrorLogController,
    KnowledgeController,
    AiController,
    UnansweredReportController,
    MarketDataController,
    MarketModeController,
    MetalsController,
    PeopleController,
    PermissionsController,
    PortfolioController,
    SettingsController,
    ProductsController,
    RoadmapController,
    RoadmapQueueTokenController,
    TradeController,
    ActivityController,
    AdminActivityController,
    BcAwaitingController,
    BcHistoryController,
    CollectionsController,
    CustomerOrdersController,
    CustomersController,
    DocumentsController,
    InvoiceCorrectionsController,
    BcFollowUpsController,
    HandoverController,
    ImportsController,
    InventoryController,
    InvoicesController,
    ItemTraceController,
    LiveStockController,
    OrdersController,
    PublicCatalogController,
    PublicPriceHistoryController,
    OrderRequestsController,
    OrderRequestsStaffController,
    ReviewController,
    SheetApplyController,
    SheetTasksController,
    StocktakeController,
    StocktakePhysicalController,
    TradesheetImportController,
];

/** Routes that are intentionally reachable without a token. Adding to this list is a security decision. */
const PUBLIC_ROUTES = new Set([
    'GET /',
    'GET /health',
    'POST /auth/login',
    // Called after the access token has expired; the refresh token in the body is the credential.
    'POST /auth/refresh',
    // An invited person has no password yet; the token from the invite email is the credential. Rate-limited.
    'POST /auth/accept-invite',
    // The phone shortcut and the laptop tool cannot sign in. Each handler refuses any call without its own shared token (ROADMAP_INTAKE_TOKEN, ROADMAP_DRAIN_TOKEN; see roadmap-queue-token.controller.ts).
    'POST /roadmap/queue/intake',
    'GET /roadmap/queue/pending',
    'POST /roadmap/queue/filed',
    // The public shop reads prices without an account; both routes are rate-limited and return only indicative prices.
    'GET /public/catalog',
    'POST /public/catalog/refresh',
    // Past market closes per metal for the shop: read-only, rate-limited, date and price only.
    'GET /public/price-history',
    // A website order request: rate-limited, and stores nothing unless ORDER_REQUESTS_ENABLED is "true".
    'POST /public/order-requests',
]);

const METHOD_NAMES: Record<number, string> = {
    [RequestMethod.GET]: 'GET',
    [RequestMethod.POST]: 'POST',
    [RequestMethod.PUT]: 'PUT',
    [RequestMethod.DELETE]: 'DELETE',
    [RequestMethod.PATCH]: 'PATCH',
};

interface RouteInfo {
    method: string;
    /** Path with route params filled in, e.g. /products/1 */
    url: string;
    /** Same path as declared, used as the allow-list key, e.g. GET /products/:id */
    key: string;
    /** @Roles on the handler, else on the controller; undefined when neither declares any. */
    roles: string[] | undefined;
    /** A @RequiresPermission / @RequiresAnyPermission on the handler or the controller. */
    permissionGated: boolean;
    /** @Public() on the handler or the controller. */
    isPublic: boolean;
}

function joinPath(...parts: string[]): string {
    return (
        '/' +
        parts
            .map((p) => p.replace(/^\/+|\/+$/g, ''))
            .filter(Boolean)
            .join('/')
    );
}

function listRoutes(): RouteInfo[] {
    const routes: RouteInfo[] = [];
    for (const controller of CONTROLLERS) {
        const base = Reflect.getMetadata(PATH_METADATA, controller) as string;
        for (const name of Object.getOwnPropertyNames(controller.prototype)) {
            const handler = (controller.prototype as Record<string, unknown>)[
                name
            ] as object;
            const method = Reflect.getMetadata(METHOD_METADATA, handler) as
                | number
                | undefined;
            if (typeof handler !== 'function' || method === undefined) continue;
            const path = Reflect.getMetadata(PATH_METADATA, handler) as string;
            const declared = joinPath(base, path);
            const verb = METHOD_NAMES[method];
            routes.push({
                method: verb,
                url: declared
                    .replace(/:metal/g, 'GOLD')
                    .replace(/:id/g, '1')
                    .replace(/:table/g, 'products')
                    // Any other route parameter (key, sku, date, ...) just needs to be a path segment.
                    .replace(/:\w+/g, '1'),
                key: `${verb} ${declared}`,
                permissionGated: [handler, controller].some(
                    (target) =>
                        Reflect.hasMetadata('requiredPermission', target) ||
                        Reflect.hasMetadata('requiredAnyPermission', target),
                ),
                isPublic: [handler, controller].some((target) =>
                    Reflect.hasMetadata('isPublic', target),
                ),
                roles:
                    (Reflect.getMetadata('roles', handler) as
                        | string[]
                        | undefined) ??
                    (Reflect.getMetadata('roles', controller) as
                        | string[]
                        | undefined),
            });
        }
    }
    return routes;
}

describe('route authentication (SEC-1 / SEC-2)', () => {
    let app: INestApplication;
    const user = {
        id: 'u1',
        email: 'staff@example.com',
        admin: false,
        role: 'SALES',
    };
    const admin = {
        id: 'u2',
        email: 'boss@example.com',
        admin: true,
        role: 'ADMIN',
    };
    const marketMode = {
        getAdjustments: jest.fn().mockResolvedValue({}),
        setAdjustments: jest.fn().mockResolvedValue({}),
    };
    const ukStaff = {
        id: 'u3',
        email: 'glasgow@example.com',
        admin: false,
        role: 'SALES',
        branch: { id: 9, name: 'Glasgow', region: 'UK' },
    };
    // Holds the analytics market key but not the pricing workbook page: the any-of route is the only one it can read.
    const marketOnly = {
        id: 'u4',
        email: 'market@example.com',
        admin: false,
        role: 'SALES',
        overrides: [
            { key: 'page.dashboard', granted: false, expiresAt: null },
            { key: 'analytics.market', granted: true, expiresAt: null },
            { key: 'page.news', granted: false, expiresAt: null },
        ],
    };
    // Assistant policy (D-24, D-25): Accounting asks about procedures but drafts only with a personal grant; Spain and the
    // UK get no assistant at all.
    const accounting = {
        id: 'u5',
        email: 'accounts@example.com',
        admin: false,
        role: 'ACCOUNTING',
    };
    const accountingDrafter = {
        id: 'u6',
        email: 'accounts2@example.com',
        admin: false,
        role: 'ACCOUNTING',
        overrides: [{ key: 'assistant.draft', granted: true, expiresAt: null }],
    };
    const esStaff = {
        id: 'u7',
        email: 'barcelona@example.com',
        admin: false,
        role: 'SALES',
        branch: { id: 12, name: 'Barcelona', region: 'ES' },
    };
    const noAssistant = {
        id: 'u8',
        email: 'off@example.com',
        admin: false,
        role: 'SALES',
        overrides: [{ key: 'assistant.use', granted: false, expiresAt: null }],
    };
    const authService = {
        validateToken: jest.fn(async (token: string) => {
            if (token === 'staff') return user;
            if (token === 'accounting') return accounting;
            if (token === 'accounting-drafter') return accountingDrafter;
            if (token === 'es') return esStaff;
            if (token === 'no-assistant') return noAssistant;
            if (token === 'admin') return admin;
            if (token === 'uk') return ukStaff;
            if (token === 'market') return marketOnly;
            if (token === 'manager') return manager;
            if (token === 'rule-editor') return ruleEditor;
            throw new (await import('@nestjs/common')).UnauthorizedException(
                'Invalid or expired token',
            );
        }),
    };
    const branches = {
        update: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const marketData = {
        getMarketData: jest.fn(),
        recalculate: jest.fn().mockResolvedValue([]),
        refresh: jest.fn().mockResolvedValue({}),
        fetchHistoricClose: jest.fn().mockResolvedValue(undefined),
        seedHistoricPrices: jest.fn().mockResolvedValue(undefined),
    };
    const figures = { month: jest.fn().mockResolvedValue({}) };
    const heldCutoff = {
        get: jest.fn().mockResolvedValue({ date: '2026-01-01' }),
        save: jest
            .fn()
            .mockImplementation((body: unknown) => Promise.resolve(body)),
    };
    const marketEvents = {
        list: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 1 }),
        remove: jest.fn().mockResolvedValue(undefined),
    };
    const intradaySpot = {
        today: jest.fn().mockResolvedValue({
            since: '2026-12-01T00:00:00.000Z',
            minPoints: 12,
            points: [],
        }),
    };
    const productsService = {
        updateStock: jest.fn().mockResolvedValue({}),
        updateShopDescription: jest.fn().mockResolvedValue({}),
    };
    const tradeService = { getBootstrap: jest.fn().mockResolvedValue({}) };
    const rulesService = {
        overview: jest.fn().mockResolvedValue({}),
        version: jest.fn().mockResolvedValue({}),
        saveDraft: jest.fn().mockResolvedValue({}),
        publish: jest.fn().mockResolvedValue({}),
        rollBack: jest.fn().mockResolvedValue({}),
    };
    // Sales rules (F-53): who holds the keys through the shipped presets or their own overrides.
    const manager = {
        id: 'u9',
        email: 'manager@example.com',
        admin: false,
        role: 'MANAGER',
    };
    const ruleEditor = {
        id: 'u10',
        email: 'editor@example.com',
        admin: false,
        role: 'SALES',
        overrides: [{ key: 'rules.edit', granted: true, expiresAt: null }],
    };

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: CONTROLLERS,
            providers: [
                { provide: APP_GUARD, useClass: JwtAuthGuard },
                { provide: APP_GUARD, useClass: RolesGuard },
                { provide: APP_GUARD, useClass: CapabilityGuard },
                { provide: APP_GUARD, useClass: PermissionGuard },
                { provide: APP_PIPE, useValue: new ZodValidationPipe() },
                { provide: AuthService, useValue: authService },
                {
                    provide: AppService,
                    useValue: { getStatus: () => ({}), getHealth: () => ({}) },
                },
                { provide: AdminOverviewService, useValue: {} },
                { provide: HealthCheckService, useValue: {} },
                { provide: ApiCatalogueService, useValue: {} },
                { provide: AuditLogService, useValue: {} },
                { provide: AppLogsService, useValue: {} },
                { provide: DbBrowserService, useValue: {} },
                { provide: DbRowWriterService, useValue: {} },
                {
                    provide: RequestMetricsService,
                    useValue: { recordLogin: jest.fn() },
                },
                { provide: BranchesService, useValue: branches },
                { provide: ErrorLogService, useValue: {} },
                { provide: KnowledgeService, useValue: {} },
                {
                    provide: NewsService,
                    useValue: {
                        list: jest.fn().mockResolvedValue({ items: [] }),
                    },
                },
                { provide: AskService, useValue: {} },
                { provide: AskStreamResponder, useValue: {} },
                { provide: QuestionLogService, useValue: {} },
                { provide: ReplyStyleService, useValue: {} },
                { provide: AnalyticsService, useValue: {} },
                { provide: PriceHistoryService, useValue: {} },
                { provide: MarketEventsService, useValue: marketEvents },
                { provide: OrderRequestsService, useValue: {} },
                { provide: HeldCutoffService, useValue: heldCutoff },
                { provide: ManagementFiguresService, useValue: figures },
                { provide: IntradaySpotService, useValue: intradaySpot },
                {
                    // The shipped presets, so the page permissions behave as they do in production.
                    provide: PermissionsService,
                    useValue: {
                        forUser: (u: {
                            role: PermissionRole;
                            admin: boolean;
                            overrides?: PermissionOverrideRow[];
                        }) =>
                            Promise.resolve(
                                effectivePermissions(
                                    u,
                                    Object.entries(
                                        DEFAULT_ROLE_PERMISSIONS,
                                    ).flatMap(([role, keys]) =>
                                        keys.map((key) => ({
                                            role: role as PermissionRole,
                                            key,
                                        })),
                                    ),
                                    u.overrides ?? [],
                                    new Date(),
                                ),
                            ),
                    },
                },
                { provide: PeopleService, useValue: {} },
                {
                    provide: PriceAlertsService,
                    useValue: { list: jest.fn().mockResolvedValue([]) },
                },
                { provide: SettingsService, useValue: {} },
                { provide: NotebookService, useValue: {} },
                {
                    provide: MorningBriefService,
                    useValue: { brief: jest.fn().mockResolvedValue({}) },
                },
                { provide: RulesService, useValue: rulesService },
                { provide: SessionsService, useValue: {} },
                { provide: NotificationsService, useValue: {} },
                { provide: MarketDataService, useValue: marketData },
                { provide: MarketModeService, useValue: marketMode },
                { provide: MetalsProvider, useValue: {} },
                { provide: MetalsCron, useValue: {} },
                { provide: FetchAttemptService, useValue: {} },
                { provide: PortfolioService, useValue: {} },
                { provide: RoadmapScopeService, useValue: {} },
                { provide: RoadmapQueueService, useValue: {} },
                { provide: ROADMAP_WRITER, useValue: {} },
                { provide: ConfigService, useValue: { get: () => undefined } },
                { provide: ProductsService, useValue: productsService },
                { provide: TradeService, useValue: tradeService },
            ],
        })
            // The controllers added for full coverage never reach their services in these tests (every request
            // is stopped by a guard), so any service they ask for can be an empty stand-in.
            .useMocker(() => ({}))
            .compile();

        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    const send = (route: Pick<RouteInfo, 'method' | 'url'>, token?: string) => {
        const req = request(app.getHttpServer() as Server)[
            route.method.toLowerCase() as 'get'
        ](route.url);
        return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };

    const protectedRoutes = listRoutes().filter(
        (r) => !PUBLIC_ROUTES.has(r.key),
    );

    it('lets everyone on the dashboard read the mode percentages but only an admin change them', async () => {
        const read = { method: 'GET', url: '/market-mode/adjustments' };
        const write = { method: 'PATCH', url: '/market-mode/adjustments' };
        const change = { GOLD: { wkdBuy: 0.03 } };
        for (const token of ['staff', 'manager', 'admin']) {
            await send(read, token).expect(200);
        }
        await send(read).expect(401);
        await send(read, 'uk').expect(403);
        for (const token of ['staff', 'manager', 'uk']) {
            await send(write, token).send(change).expect(403);
        }
        expect(marketMode.setAdjustments).not.toHaveBeenCalled();
        await send(write, 'admin').send(change).expect(200);
        expect(marketMode.setAdjustments).toHaveBeenCalledTimes(1);
    });

    it('keeps market events to people who can see the Market tab', async () => {
        const event = { date: '2027-01-27', title: 'Fed rate decision' };
        const add = { method: 'POST', url: '/analytics/market-events' };
        const remove = { method: 'DELETE', url: '/analytics/market-events/1' };

        // 'market' holds the tab key without the Analytics page itself.
        for (const token of ['staff', 'uk', 'market']) {
            await send({ method: 'GET', url: add.url }, token).expect(403);
            await send(add, token).send(event).expect(403);
            await send(remove, token).expect(403);
        }
        expect(marketEvents.create).not.toHaveBeenCalled();
        expect(marketEvents.remove).not.toHaveBeenCalled();

        await send(add, 'admin').send(event).expect(201);
        expect(marketEvents.create).toHaveBeenCalledWith(
            { ...event, note: '' },
            'boss@example.com',
        );
        await send(add, 'admin').send({ date: 'soon' }).expect(400);
        await send(remove, 'admin').expect(204);
    });

    it('discovers the routes it is meant to guard', () => {
        expect(listRoutes().length).toBeGreaterThan(30);
        // A typo in the allow-list must not silently turn into "nothing is public".
        const keys = new Set(listRoutes().map((r) => r.key));
        for (const publicKey of PUBLIC_ROUTES)
            expect(keys).toContain(publicKey);
    });

    it.each(protectedRoutes.map((r) => [r.key, r] as const))(
        '%s rejects a request with no token',
        async (_key, route) => {
            await send(route).expect(401);
        },
    );

    it.each(protectedRoutes.map((r) => [r.key, r] as const))(
        '%s rejects an invalid token',
        async (_key, route) => {
            await send(route, 'bogus').expect(401);
        },
    );

    it.each([
        'Bearer  x',
        'Bearer ',
        'Bearer a b',
        'bearer staff',
        'Bearer\tstaff',
    ])(
        'rejects an empty or malformed bearer header (%j) with 401 without checking a token',
        async (header) => {
            await request(app.getHttpServer() as Server)
                .get('/auth/me')
                .set('Authorization', header)
                .expect(401);
            expect(authService.validateToken).not.toHaveBeenCalled();
        },
    );

    it('verifies a token once per request even when a route also declares @UseGuards(JwtAuthGuard)', async () => {
        // GET /branches has both the global guard and a route-level JwtAuthGuard.
        const res = await send({ method: 'GET', url: '/branches' }, 'staff');
        expect(res.status).toBe(403);
        expect(authService.validateToken).toHaveBeenCalledTimes(1);
    });

    // A write route that forgets @Roles is open to every signed-in user. Adding a route to this list is a
    // decision that it is meant for non-admin staff; anything else must declare its roles.
    describe('write routes declare who may call them', () => {
        const NON_ADMIN_WRITES = new Set([
            'POST /portfolio/build',
            'POST /portfolio/profit-analysis',
            'POST /trade/cart',
            'POST /trade/melt',
            'POST /market-data/recalculate',
            'POST /market-data/refresh',
            'POST /errors/client',
            'POST /ai/ask',
            'POST /ai/ask/stream',
            // Rates the caller's own answer; the service refuses a question someone else asked.
            'POST /ai/questions/:id/feedback',
            // Settings: each writes only the caller's own preferences, sessions or notifications.
            'PUT /settings/me',
            'DELETE /settings/sessions/:id',
            'POST /settings/sessions/sign-out-others',
            'POST /notifications/read',
            // Each person saves their own look; the route only ever writes the caller's own row.
            'PUT /auth/me/ui-settings',
        ]);

        const writeRoutes = listRoutes().filter(
            (r) => r.method !== 'GET' && !PUBLIC_ROUTES.has(r.key),
        );

        it('finds the write routes it is meant to check', () => {
            expect(writeRoutes.length).toBeGreaterThan(15);
            const keys = new Set(listRoutes().map((r) => r.key));
            for (const allowed of NON_ADMIN_WRITES)
                expect(keys).toContain(allowed);
        });

        it.each(writeRoutes.map((r) => [r.key, r] as const))(
            '%s has @Roles or is on the non-admin allow-list',
            (_key, route) => {
                if (NON_ADMIN_WRITES.has(route.key)) {
                    // Allow-listed routes must not quietly become admin-only without the list being updated.
                    expect(route.roles ?? []).toEqual([]);
                } else {
                    // A write gated by a page permission alone (stocktake, inventory, imports, orders, customers, trade
                    // sheets) is the open question A5 step 5 (J2, J3); until Adrian decides, a permission counts.
                    expect(
                        route.roles !== undefined || route.permissionGated,
                    ).toBe(true);
                }
            },
        );
    });

    describe('deny by default (A5)', () => {
        it('covers every controller in the app', () => {
            const srcRoot = path.join(__dirname, '..', '..');
            const walk = (dir: string): string[] =>
                fs
                    .readdirSync(dir, { withFileTypes: true })
                    .flatMap((e) =>
                        e.isDirectory()
                            ? walk(path.join(dir, e.name))
                            : e.name.endsWith('.ts') &&
                                !e.name.endsWith('.spec.ts')
                              ? [path.join(dir, e.name)]
                              : [],
                    );
            const declared = walk(srcRoot).flatMap((file) =>
                [
                    ...fs
                        .readFileSync(file, 'utf8')
                        .matchAll(/^export class (\w+Controller)\b/gm),
                ].map((m) => m[1]),
            );
            expect(declared.length).toBeGreaterThanOrEqual(40);
            expect(CONTROLLERS.map((c) => c.name).sort()).toEqual(
                declared.sort(),
            );
        });

        it.each(listRoutes().map((r) => [r.key, r] as const))(
            '%s states who may call it',
            (_key, route) => {
                // A signed-in-only route says so with @AnySignedInUser() (roles []); anything else is refused by RolesGuard.
                expect(
                    route.isPublic ||
                        route.roles !== undefined ||
                        route.permissionGated,
                ).toBe(true);
            },
        );

        it('refuses a signed-in admin on a route nobody declared', async () => {
            @Controller('undeclared-probe')
            class UndeclaredController {
                @Get()
                list() {
                    return [];
                }
            }
            const probe = await Test.createTestingModule({
                controllers: [UndeclaredController],
                providers: [
                    { provide: APP_GUARD, useClass: JwtAuthGuard },
                    { provide: APP_GUARD, useClass: RolesGuard },
                    { provide: AuthService, useValue: authService },
                ],
            }).compile();
            const probeApp = probe.createNestApplication();
            await probeApp.init();
            await request(probeApp.getHttpServer() as Server)
                .get('/undeclared-probe')
                .set('Authorization', 'Bearer admin')
                .expect(403);
            await probeApp.close();
        });
    });

    describe('vendor-quota and write endpoints', () => {
        it.each([
            '/admin/health',
            '/admin/health/history',
            '/admin/health/fetch-history',
            '/admin/health/settings',
            '/admin/health/diagnostics',
        ])('GET %s is admin-only', async (url) => {
            await send({ method: 'GET', url }, 'staff').expect(403);
        });

        it('POST /market-data/seed-history is admin-only', async () => {
            await send(
                { method: 'POST', url: '/market-data/seed-history' },
                'staff',
            ).expect(403);
            expect(marketData.seedHistoricPrices).not.toHaveBeenCalled();

            await send(
                { method: 'POST', url: '/market-data/seed-history' },
                'admin',
            ).expect(201);
            expect(marketData.seedHistoricPrices).toHaveBeenCalledTimes(1);
        });

        it('PATCH /branches/:id is admin-only', async () => {
            await send({ method: 'PATCH', url: '/branches/1' }, 'staff')
                .send({ phone: '01 555 0100' })
                .expect(403);
            expect(branches.update).not.toHaveBeenCalled();

            await send({ method: 'PATCH', url: '/branches/1' }, 'admin')
                .send({ phone: '01 555 0100' })
                .expect(200);
            expect(branches.update).toHaveBeenCalledTimes(1);
        });

        it('GET /market-data/historic-close/debug is admin-only', async () => {
            await send(
                { method: 'GET', url: '/market-data/historic-close/debug' },
                'staff',
            ).expect(403);
            expect(marketData.fetchHistoricClose).not.toHaveBeenCalled();

            await send(
                {
                    method: 'GET',
                    url: '/market-data/historic-close/debug?date=2026-09-01',
                },
                'admin',
            ).expect(200);
            expect(marketData.fetchHistoricClose).toHaveBeenCalledWith(
                '2026-09-01',
            );
        });

        it('POST /market-data/refresh works for any signed-in user (the desk Refresh button)', async () => {
            await send(
                { method: 'POST', url: '/market-data/refresh' },
                'staff',
            ).expect(201);
            expect(marketData.refresh).toHaveBeenCalledTimes(1);
        });
    });

    // The API is the real boundary for branch rules: a UK branch calling these directly is refused,
    // whatever the web app shows. The controllers are the ones marked @RequiresCapability.
    it.each([
        ['staff', 200],
        ['uk', 200],
        ['market', 403],
    ])('GET /news as %s answers %i', async (token, status) => {
        await request(app.getHttpServer() as Server)
            .get('/news')
            .set('Authorization', `Bearer ${token}`)
            .expect(status);
    });

    // A new page: the admin only, until Roles & permissions hands it to a role.
    it.each([
        ['admin', 200],
        ['staff', 403],
        ['uk', 403],
    ])('GET /morning-brief as %s answers %i', async (token, status) => {
        await request(app.getHttpServer() as Server)
            .get('/morning-brief')
            .set('Authorization', `Bearer ${token}`)
            .expect(status);
    });

    describe('branch capabilities', () => {
        const gated = (cap: string) =>
            protectedRoutes.filter((r) =>
                [
                    Reflect.getMetadata(
                        'requiredCapability',
                        CONTROLLERS.find(
                            (c) =>
                                r.key.split(' ')[1].split('/')[1] ===
                                Reflect.getMetadata(PATH_METADATA, c),
                        ) ?? Object,
                    ),
                ].includes(cap),
            );

        it('finds the pricing and assistant routes it is meant to check', () => {
            expect(gated('pricingWorkbook').length).toBeGreaterThan(8);
            expect(gated('assistant').length).toBe(6);
        });

        it.each(
            [...gated('pricingWorkbook'), ...gated('assistant')].map(
                (r) => [r.key, r] as const,
            ),
        )('%s refuses a UK branch', async (_key, route) => {
            await send(route, 'uk').expect(403);
        });

        it('still serves the same routes to an Irish branch', async () => {
            const res = await send(
                { method: 'GET', url: '/trade/GOLD/bootstrap' },
                'staff',
            );
            expect([401, 403]).not.toContain(res.status);
        });

        it('lets a UK branch read the Knowledge Center list', async () => {
            const res = await send(
                { method: 'GET', url: '/knowledge/documents' },
                'uk',
            );
            expect([401, 403]).not.toContain(res.status);
        });
    });

    // Who may use the assistant (F-47; decisions D-24, D-25), tested straight against the API as a client that ignores
    // what the web app shows would call it. Every question costs tokens, but the per-user quota and spend breaker bound
    // that. (No-token and bad-token cases are covered above.)
    describe('AI assistant', () => {
        const ASK_ROUTES: [string, string][] = [
            ['POST', '/ai/ask'],
            ['POST', '/ai/ask/stream'],
        ];
        const ALL_ROUTES: [string, string][] = [
            ['GET', '/ai/status'],
            ...ASK_ROUTES,
        ];
        const ask = (url: string, token: string, mode: string) =>
            send({ method: 'POST', url }, token).send({
                question: 'VAT?',
                mode,
            });
        // The AskService is a stub here, so an allowed call may still fail in the handler; it must not be an auth refusal.
        const notRefused = (status: number) =>
            expect([401, 403]).not.toContain(status);

        it.each(ALL_ROUTES)(
            '%s %s is not blocked for Irish Sales staff',
            async (method, url) => {
                const res = await send({ method, url }, 'staff').send({
                    question: 'VAT?',
                });
                notRefused(res.status);
            },
        );

        it.each(ASK_ROUTES)(
            '%s %s lets Sales draft email and WhatsApp replies',
            async (_m, url) => {
                notRefused((await ask(url, 'staff', 'email')).status);
                notRefused((await ask(url, 'staff', 'whatsapp')).status);
            },
        );

        it.each(ASK_ROUTES)(
            '%s %s lets Accounting ask about procedures',
            async (_m, url) => {
                notRefused((await ask(url, 'accounting', 'procedures')).status);
            },
        );

        it.each(ASK_ROUTES)(
            '%s %s refuses Accounting a draft mode sent directly to the API',
            async (_m, url) => {
                await ask(url, 'accounting', 'email').expect(403);
                await ask(url, 'accounting', 'whatsapp').expect(403);
            },
        );

        it.each(ASK_ROUTES)(
            '%s %s lets Accounting draft with a personal grant',
            async (_m, url) => {
                notRefused(
                    (await ask(url, 'accounting-drafter', 'email')).status,
                );
            },
        );

        it.each(ASK_ROUTES)(
            '%s %s rejects an unknown mode instead of guessing',
            async (_m, url) => {
                await ask(url, 'accounting', 'EMAIL').expect(400);
            },
        );

        it.each(ALL_ROUTES)(
            '%s %s refuses a Spanish branch',
            async (method, url) => {
                await send({ method, url }, 'es')
                    .send({ question: 'VAT?' })
                    .expect(403);
            },
        );

        it.each(ALL_ROUTES)(
            '%s %s refuses someone whose assistant.use was removed',
            async (method, url) => {
                await send({ method, url }, 'no-assistant')
                    .send({ question: 'VAT?' })
                    .expect(403);
            },
        );

        it('refuses the X-View-As header as a way round drafting for non-admins', async () => {
            await send({ method: 'POST', url: '/ai/ask' }, 'accounting')
                .set('X-View-As', 'SALES')
                .send({ question: 'VAT?', mode: 'email' })
                .expect(403);
        });

        it('applies the same rule to an admin viewing the app as Accounting', async () => {
            await send({ method: 'POST', url: '/ai/ask' }, 'admin')
                .set('X-View-As', 'ACCOUNTING')
                .send({ question: 'VAT?', mode: 'email' })
                .expect(403);
        });

        it.each([
            ['GET', '/ai/reply-style'],
            ['PUT', '/ai/reply-style'],
        ])('%s %s is refused to non-admin staff', async (method, url) => {
            const res = await send({ method, url }, 'staff').send({
                guide: '',
                examples: '',
            });
            expect(res.status).toBe(403);
        });
    });

    describe('sales rules', () => {
        const draft = {
            version: 1,
            revision: 0,
            rules: { offers: [], offerRules: {}, fallbacks: {}, limits: {} },
        };
        const calls = {
            read: (token: string) =>
                send({ method: 'GET', url: '/rules' }, token),
            readVersion: (token: string) =>
                send({ method: 'GET', url: '/rules/versions/1' }, token),
            save: (token: string) =>
                send({ method: 'PUT', url: '/rules/draft' }, token).send(draft),
            publish: (token: string) =>
                send(
                    { method: 'POST', url: '/rules/draft/publish' },
                    token,
                ).send({ version: 1, revision: 1 }),
            rollBack: (token: string) =>
                send(
                    { method: 'POST', url: '/rules/versions/1/rollback' },
                    token,
                ),
        };

        it.each(['manager', 'admin'])(
            'lets a %s read, save, publish and roll back',
            async (token) => {
                for (const call of Object.values(calls))
                    await call(token).expect(200);
            },
        );

        it.each(['staff', 'accounting'])(
            'refuses %s everything, reading included',
            async (token) => {
                for (const call of Object.values(calls))
                    await call(token).expect(403);
                for (const stub of Object.values(rulesService))
                    expect(stub).not.toHaveBeenCalled();
            },
        );

        it('keeps publishing and rolling back apart from editing', async () => {
            await calls.read('rule-editor').expect(200);
            await calls.save('rule-editor').expect(200);
            await calls.publish('rule-editor').expect(403);
            await calls.rollBack('rule-editor').expect(403);
        });

        it('refuses an admin viewing the app as Sales', async () => {
            await calls.save('admin').set('X-View-As', 'SALES').expect(403);
        });

        it.each([
            ['no version', { revision: 0, rules: draft.rules }],
            ['no revision', { version: 1, rules: draft.rules }],
            ['no rules', { version: 1, revision: 0 }],
            [
                'a rule naming a missing offer',
                {
                    version: 1,
                    revision: 0,
                    rules: { ...draft.rules, fallbacks: { all: 'nothing' } },
                },
            ],
        ])('answers 400 to a draft with %s', async (_why, body) => {
            await send({ method: 'PUT', url: '/rules/draft' }, 'manager')
                .send(body)
                .expect(400);
            expect(rulesService.saveDraft).not.toHaveBeenCalled();
        });

        it('answers 400 to a version that is not a number', async () => {
            await send(
                { method: 'GET', url: '/rules/versions/abc' },
                'manager',
            ).expect(400);
        });
    });

    describe('Knowledge Center editing', () => {
        it.each([
            ['PATCH', '/knowledge/documents/pricing'],
            ['POST', '/knowledge/documents/pricing/status'],
        ])('%s %s is admin-only', async (method, url) => {
            await send({ method, url }, 'staff').send({}).expect(403);
        });
    });

    describe('class-level admin gating', () => {
        it.each([
            ['GET', '/metals/cron-status'],
            ['POST', '/metals/clear-cache'],
            ['GET', '/metals/fetch-log'],
            ['GET', '/errors'],
            ['DELETE', '/errors'],
        ])(
            '%s %s is admin-only without a per-route decorator',
            async (method, url) => {
                await send({ method, url }, 'staff').expect(403);
            },
        );

        it('POST /errors/client stays open to every signed-in user inside the admin-only controller', async () => {
            const res = await send(
                { method: 'POST', url: '/errors/client' },
                'staff',
            ).send({ reports: [] });
            // The ErrorLogService is a stub here, so the handler may fail; it must not be an auth refusal.
            expect([401, 403]).not.toContain(res.status);
        });
    });

    describe('query parameters are validated, not defaulted (0.12)', () => {
        it.each([
            ['GET', '/errors?limit=abc'],
            ['GET', '/errors?limit=501'],
            ['GET', '/admin/audit?limit=0'],
            ['GET', '/admin/logs?level=loud'],
            ['GET', '/admin/db/tables/products/rows?page=0'],
            ['GET', '/admin/db/tables/products/rows?pageSize=999'],
            ['GET', '/admin/db/tables/products/rows?dir=sideways'],
            ['GET', '/metals/fetch-log?limit=-1'],
            ['POST', '/market-data/backfill-history?years=11'],
            ['POST', '/metals/COPPER/retry'],
        ])('%s %s is a 400 for an admin', async (method, url) => {
            await send({ method, url }, 'admin').expect(400);
        });
    });

    describe('input validation (SEC-3)', () => {
        it('rejects an unknown metal on GET /trade/:metal/bootstrap before any lookup', async () => {
            await send(
                { method: 'GET', url: '/trade/COPPER/bootstrap' },
                'staff',
            ).expect(400);
            expect(tradeService.getBootstrap).not.toHaveBeenCalled();

            await send(
                { method: 'GET', url: '/trade/GOLD/bootstrap' },
                'staff',
            ).expect(200);
            expect(tradeService.getBootstrap).toHaveBeenCalledWith('GOLD');
        });

        it.each([{ GOLD: 'abc' }, { GOLD: -5 }, { SILVER: 0 }])(
            'rejects recalculate overrides %j',
            async (body) => {
                await send(
                    { method: 'POST', url: '/market-data/recalculate' },
                    'staff',
                )
                    .send(body)
                    .expect(400);
                expect(marketData.recalculate).not.toHaveBeenCalled();
            },
        );

        it('accepts valid recalculate overrides', async () => {
            await send(
                { method: 'POST', url: '/market-data/recalculate' },
                'staff',
            )
                .send({ GOLD: 3000 })
                .expect(201);
            expect(marketData.recalculate).toHaveBeenCalledWith({ GOLD: 3000 });
        });

        it.each(['garbage', '2026-02-30', '2026-9-1'])(
            'rejects historic-close date %j',
            async (date) => {
                await send(
                    {
                        method: 'GET',
                        url: `/market-data/historic-close/debug?date=${date}`,
                    },
                    'admin',
                ).expect(400);
                expect(marketData.fetchHistoricClose).not.toHaveBeenCalled();
            },
        );

        it.each([
            { stock_quantity: -1 },
            { stock_quantity: 1.5 },
            { stock_quantity: '5' },
            {},
        ])('rejects stock update body %j', async (body) => {
            await send(
                { method: 'PATCH', url: '/products/admin/products/1/stock' },
                'admin',
            )
                .send(body)
                .expect(400);
            expect(productsService.updateStock).not.toHaveBeenCalled();
        });

        it('accepts a valid stock update', async () => {
            await send(
                { method: 'PATCH', url: '/products/admin/products/1/stock' },
                'admin',
            )
                .send({ stock_quantity: 7 })
                .expect(200);
            expect(productsService.updateStock).toHaveBeenCalledWith(
                1,
                7,
                'boss@example.com',
            );
        });
    });

    describe('shop text', () => {
        const route = {
            method: 'PATCH',
            url: '/products/admin/products/1/shop-description',
        };

        it('is refused to anonymous and non-admin callers', async () => {
            await send(route).send({ shopDescription: 'x' }).expect(401);
            await send(route, 'staff')
                .send({ shopDescription: 'x' })
                .expect(403);
            expect(
                productsService.updateShopDescription,
            ).not.toHaveBeenCalled();
        });

        it.each([
            {},
            { shopDescription: 5 },
            { shopDescription: 'x'.repeat(2001) },
        ])('rejects body %#', async (body) => {
            await send(route, 'admin').send(body).expect(400);
            expect(
                productsService.updateShopDescription,
            ).not.toHaveBeenCalled();
        });

        it('passes the trimmed text on for an admin', async () => {
            await send(route, 'admin')
                .send({ shopDescription: '  A bar.  ' })
                .expect(200);
            expect(productsService.updateShopDescription).toHaveBeenCalledWith(
                1,
                { shopDescription: 'A bar.' },
                'boss@example.com',
            );
        });
    });

    describe('assistant answer ratings', () => {
        const ratings = { method: 'GET', url: '/analytics/ai-ratings' };

        it.each(['staff', 'market'])('refuses %s', async (who) => {
            await send(ratings, who).expect(403);
        });

        it('lets an admin past the guards', async () => {
            const res = await send(ratings, 'admin');
            expect([401, 403, 404]).not.toContain(res.status);
        });
    });

    describe('price alerts', () => {
        const list = { method: 'GET', url: '/price-alerts' };

        it('needs the analytics page and the market key', async () => {
            await send(list, 'staff').expect(403);
            await send(list, 'market').expect(403);
            await send(list, 'admin').expect(200);
        });

        it('answers 401 to a caller with no token', async () => {
            await request(app.getHttpServer() as Server)
                .get('/price-alerts')
                .expect(401);
        });

        it('rejects a price that is not above zero', async () => {
            await send({ method: 'POST', url: '/price-alerts' }, 'admin')
                .send({ metalType: 'GOLD', direction: 'above', priceEur: 0 })
                .expect(400);
        });

        it('rejects an id that is not a number', async () => {
            await send(
                { method: 'DELETE', url: '/price-alerts/abc' },
                'admin',
            ).expect(400);
        });
    });

    describe('held cut-off', () => {
        const put = (token?: string) => {
            const req = request(app.getHttpServer() as Server).put(
                '/analytics/held-cutoff',
            );
            return token ? req.set('Authorization', `Bearer ${token}`) : req;
        };

        it.each(['not-a-date', '2026-02-30', '01/02/2026', '', '2026-13-01'])(
            'answers 400 to an admin sending %p, and saves nothing',
            async (date) => {
                await put('admin').send({ date }).expect(400);
                expect(heldCutoff.save).not.toHaveBeenCalled();
            },
        );

        it('answers 400 to an admin sending no date', async () => {
            await put('admin').send({}).expect(400);
            expect(heldCutoff.save).not.toHaveBeenCalled();
        });

        it('answers 403 to a non-admin, even with a valid date', async () => {
            await put('staff').send({ date: '2026-03-01' }).expect(403);
            expect(heldCutoff.save).not.toHaveBeenCalled();
        });

        it('answers 401 to a caller with no token', async () => {
            await put().send({ date: '2026-03-01' }).expect(401);
        });

        it('lets an admin save a real date', async () => {
            const res = await put('admin')
                .send({ date: '2026-03-01' })
                .expect(200);
            expect(res.body).toEqual({ date: '2026-03-01' });
            expect(heldCutoff.save).toHaveBeenCalledWith(
                { date: '2026-03-01' },
                'boss@example.com',
            );
        });
    });

    describe('GET /analytics/management', () => {
        const get = (query = '') => ({
            method: 'GET',
            url: `/analytics/management${query}`,
        });

        it('is for admins only', async () => {
            await send(get(), 'staff').expect(403);
            await send(get()).expect(401);
            await send(get(), 'admin').set('X-View-As', 'MANAGER').expect(403);
        });

        it('passes a real month on, and refuses anything else', async () => {
            await send(get('?month=2026-11'), 'admin').expect(200);
            expect(figures.month).toHaveBeenLastCalledWith('2026-11');
            await send(get('?month=2026-13'), 'admin').expect(400);
        });
    });

    describe('GET /market-data/intraday', () => {
        const intraday = { method: 'GET', url: '/market-data/intraday' };

        it('is readable with the pricing workbook page', async () => {
            await send(intraday, 'staff').expect(200);
        });

        it('is readable with the analytics market key alone', async () => {
            await send(intraday, 'market').expect(200);
        });

        it('keeps the rest of the pricing workbook closed to that person', async () => {
            await send({ method: 'GET', url: '/market-data' }, 'market').expect(
                403,
            );
        });

        it('answers 401 without a token', async () => {
            await send(intraday).expect(401);
        });
    });

    describe('page permissions and "view as"', () => {
        const analytics = { method: 'GET', url: '/analytics/spot' };
        const adminConsole = { method: 'GET', url: '/admin/overview' };
        const workbook = { method: 'GET', url: '/trade/GOLD/bootstrap' };

        it('keeps a page nobody has been given away from non-admins, and open to an admin', async () => {
            await send(analytics, 'staff').expect(403);
            const res = await send(analytics, 'admin');
            expect(res.status).not.toBe(403);
        });

        it('shows an admin the app as a manager: no admin console', async () => {
            await send(adminConsole, 'admin')
                .set('X-View-As', 'MANAGER')
                .expect(403);
        });

        it('shows an admin the app as UK branch staff: no pricing workbook', async () => {
            await send(workbook, 'admin')
                .set('X-View-As', 'SALES:UK')
                .expect(403);
        });

        it('ignores an unknown value, so the admin keeps their own access', async () => {
            const res = await send(adminConsole, 'admin').set(
                'X-View-As',
                'ADMIN',
            );
            expect(res.status).not.toBe(403);
        });

        it('never lets a non-admin use the header to change who they are', async () => {
            const res = await send(analytics, 'staff').set(
                'X-View-As',
                'MANAGER',
            );
            expect(res.status).toBe(403);
        });
    });
});
