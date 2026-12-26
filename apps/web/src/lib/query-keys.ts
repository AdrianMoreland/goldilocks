import type { MeltCategoryKey, ProfitAnalysisRequest, TradeCartRequest } from '@goldilocks/shared-types';

export const queryKeys = {
    // Spot prices + products + historic data, fetched as one consistent snapshot from GET /market-data.
    marketData: {
        /** The customer screen's copy: server prices only, never a dashboard recalculation. */
        customer: ['market-data', 'customer'] as const,
        all: ['market-data'] as const,
        // Today's points since Dublin midnight, behind the chart's 1D range.
        intraday: ['market-data', 'intraday'] as const,
    },
    // GET /market-data/spot-status: the light 2-minute poll behind the price status.
    spotStatus: ['spot-status'] as const,
    marketMode: ['market-mode'] as const,
    marketAdjustments: ['market-mode', 'adjustments'] as const,
    news: ['news'] as const,
    // Keyed by user: the brief holds their own to-dos.
    morningBrief: (userId: string) => ['morning-brief', userId] as const,
    // Keyed by user: signing in as someone else in the same browser must never show the previous person's tabs.
    permissions: { all: ['permissions'] as const, me: (userId: string) => ['permissions', 'me', userId] as const },
    analyticsAll: ['analytics'] as const,
    analyticsHeldCutoff: ['analytics', 'held-cutoff'] as const,
    analyticsSpotHistory: ['analytics', 'spot-history'] as const,
    analytics: (userId: string, tab: string, preset: string) => ['analytics', userId, tab, preset] as const,
    people: { list: ['people', 'list'] as const, matrix: ['people', 'matrix'] as const },
    // Keyed by viewer: a private account is visible only to its owner.
    activity: {
        overview: (viewerId: string, preset: string) => ['activity', viewerId, 'overview', preset] as const,
        person: (viewerId: string, id: string, preset: string) => ['activity', viewerId, 'person', id, preset] as const,
    },
    settings: {
        me: (userId: string) => ['settings', 'me', userId] as const,
        quoteTemplate: ['settings', 'quote-template'] as const,
        messageTemplates: ['settings', 'message-templates'] as const,
        sessions: (userId: string) => ['settings', 'sessions', userId] as const,
    },
    notifications: (userId: string) => ['notifications', userId] as const,
    priceAlerts: (userId: string) => ['price-alerts', userId] as const,
    documents: {
        list: ['documents', 'list'] as const,
        correction: (invoiceNo: string) => ['documents', 'correction', invoiceNo] as const,
        followUps: ['documents', 'bc-follow-ups'] as const,
    },
    orderRequests: {
        list: ['order-requests', 'list'] as const,
    },
    tradesheets: {
        all: ['tradesheets'] as const,
        sales: (q: string, metal: string, offset: number) => ['tradesheets', 'sales', q, metal, offset] as const,
        lots: (view: string, q: string, metal: string, offset: number) => ['tradesheets', 'lots', view, q, metal, offset] as const,
        lot: (id: number) => ['tradesheets', 'lot', id] as const,
        plines: (saleId: number) => ['tradesheets', 'plines', saleId] as const,
    },
    customerOrders: {
        list: ['customer-orders', 'list'] as const,
        expected: ['customer-orders', 'expected'] as const,
    },
    orders: {
        list: (queue: string, q: string) => ['orders', 'list', queue, q] as const,
        detail: (id: number) => ['orders', 'detail', id] as const,
        tasks: (status: string) => ['orders', 'tasks', status] as const,
        handover: ['orders', 'handover'] as const,
        collectionChecks: ['orders', 'collection-checks'] as const,
        all: ['orders'] as const,
    },
    stocktake: {
        list: ['stocktake', 'list'] as const,
        detail: (id: number) => ['stocktake', 'detail', id] as const,
        register: (id: number) => ['stocktake', 'register', id] as const,
        bcItems: ['stocktake', 'bc-items'] as const,
    },
    liveStock: {
        all: ['live-stock'] as const,
        branches: ['live-stock', 'branches'] as const,
        productLevels: ['live-stock', 'product-levels'] as const,
        board: (branch: string, metal: string) => ['live-stock', 'board', branch, metal] as const,
        history: (lineId: number) => ['live-stock', 'history', lineId] as const,
    },
    items: {
        trace: (serial: string) => ['items', 'trace', serial] as const,
        shippedNotCollected: ['items', 'shipped-not-collected'] as const,
    },
    review: {
        all: ['review'] as const,
        productNames: (view: string, offset: number) => ['review', 'product-names', view, offset] as const,
        aliasUsage: (id: number) => ['review', 'alias-usage', id] as const,
        salesProducts: ['review', 'sales-products'] as const,
        pricingProducts: ['review', 'pricing-products'] as const,
    },
    // Keyed by user, like permissions: notes are private. Customer names and numbers are never part of a key.
    notebook: {
        all: ['notebook'] as const,
        note: (userId: string, id: number) => ['notebook', userId, 'note', id] as const,
        lists: (userId: string) => ['notebook', userId, 'list'] as const,
        today: (userId: string) => ['notebook', userId, 'today'] as const,
        links: (userId: string, noteId: number, customerId: number) => ['notebook', userId, 'links', noteId, customerId] as const,
        stock: (userId: string, productIds: number[]) => ['notebook', userId, 'stock', productIds] as const,
        colleagues: (userId: string) => ['notebook', userId, 'colleagues'] as const,
        targets: (userId: string) => ['notebook', userId, 'targets'] as const,
        requested: (userId: string) => ['notebook', userId, 'requested'] as const,
    },
    // Outside `notebook`: saving a note must not run the trade-sheet check again.
    notebookClosePaid: (userId: string) => ['notebook-close-paid', userId] as const,
    roadmap: ['roadmap'] as const,
    roadmapInbox: ['roadmap', 'inbox'] as const,
    roadmapScope: ['roadmap', 'scope'] as const,
    roadmapQueue: ['roadmap', 'queue'] as const,
    trade: {
        // Shared by the Trade tab and Portfolio's P/L subtab - same key on
        // purpose (see usePortfolioPL), so opening both doesn't double the
        // network call for the same bootstrap data.
        bootstrap: (metal: string) => ['trade', 'bootstrap', metal] as const,
        cart: (payload: TradeCartRequest | null) => ['trade', 'cart', payload] as const,
        melt: (payload: { category: MeltCategoryKey; weight: number; customSpot?: number } | null) => ['trade', 'melt', payload] as const,
    },
    portfolio: {
        profitAnalysis: (payload: ProfitAnalysisRequest | null) => ['portfolio', 'profit-analysis', payload] as const,
    },
    knowledge: {
        documents: ['knowledge', 'documents'] as const,
    },
    ai: {
        status: ['ai', 'status'] as const,
    },
    admin: {
        cronStatus: ['admin', 'cron-status'] as const,
        branches: ['admin', 'branches'] as const,
        fetchMetrics: ['admin', 'fetch-metrics'] as const,
        fetchLog: ['admin', 'fetch-log'] as const,
        deletedProducts: ['admin', 'deleted-products'] as const,
        inactiveProducts: ['admin', 'inactive-products'] as const,
        shopText: ['admin', 'shop-text'] as const,
        errorLog: ['admin', 'error-log'] as const,
        overview: ['admin', 'overview'] as const,
        health: ['admin', 'health'] as const,
        healthChecks: ['admin', 'health', 'checks'] as const,
        healthFetches: (result: string, trigger: string, period: string, limit: number) => ['admin', 'health', 'fetches', result, trigger, period, limit] as const,
        healthSettings: ['admin', 'health', 'settings'] as const,
        logs: (level: string, q: string) => ['admin', 'logs', level, q] as const,
        audit: ['admin', 'audit'] as const,
        endpoints: ['admin', 'endpoints'] as const,
        dbTables: ['admin', 'db', 'tables'] as const,
        dbRows: (table: string, page: number, sort: string, dir: string, q: string) => ['admin', 'db', 'rows', table, page, sort, dir, q] as const,
    },
};