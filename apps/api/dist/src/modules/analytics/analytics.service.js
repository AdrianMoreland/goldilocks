"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AnalyticsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnalyticsService = void 0;
exports.dublinToday = dublinToday;
exports.quoteEpisodes = quoteEpisodes;
const common_1 = require("@nestjs/common");
const shared_types_1 = require("@goldilocks/shared-types");
const client_1 = require("../../../prisma/generated/client");
const prisma_service_1 = require("../../infrastructure/prisma/prisma.service");
const redis_service_1 = require("../../infrastructure/redis/redis.service");
const analytics_shape_1 = require("./analytics.shape");
const CACHE_TTL_SECONDS = 300;
const TZ = 'Europe/Dublin';
const METALS = ['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM'];
const FIRST_REAL_TRADE_DATE = '2000-01-01';
function dublinToday(now = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}
const num = (v) => v === null || v === undefined ? null : Number(v);
function kpi(key, label, unit, value, previous, hint) {
    return {
        key,
        label,
        unit,
        value: num(value),
        previous: num(previous),
        ...(hint ? { hint } : {}),
    };
}
let AnalyticsService = class AnalyticsService {
    static { AnalyticsService_1 = this; }
    prisma;
    redis;
    constructor(prisma, redis) {
        this.prisma = prisma;
        this.redis = redis;
    }
    async cached(tab, preset, build) {
        const today = dublinToday();
        const key = `analytics:${tab}:${preset}:${today}`;
        const hit = await this.redis.get(key);
        if (hit)
            return hit;
        const result = await build((0, shared_types_1.resolveAnalyticsPeriod)(preset, today));
        await this.redis.set(key, result, CACHE_TTL_SECONDS);
        return result;
    }
    pricing(preset) {
        return this.cached('pricing', preset, async (period) => {
            const { current, previous } = period;
            const [closes, products, history, mode, prevCloses] = await Promise.all([
                this.prisma.$queryRaw `
                    SELECT ("recordedAt" AT TIME ZONE ${TZ})::date AS day, "metalType"::text AS metal,
                           ((array_agg("priceEur" ORDER BY "recordedAt" DESC))[1])::float8 AS close
                    FROM historic_spot_prices
                    WHERE ("recordedAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2 ORDER BY 1`,
                this.prisma.product.findMany({
                    where: { isActive: true, deletedAt: null },
                    select: {
                        id: true,
                        name: true,
                        metalType: true,
                        category: true,
                        spreadSell: true,
                        spreadBuy: true,
                    },
                    orderBy: { name: 'asc' },
                }),
                this.prisma.$queryRaw `
                    SELECT day, "metalType"::text AS metal, avg("spreadSell")::float8 AS premium,
                           (SELECT min(day) FROM product_price_snapshots) AS first
                    FROM product_price_snapshots
                    WHERE day BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2 ORDER BY 1`,
                this.prisma.marketModeState.findUnique({
                    where: { id: 1 },
                }),
                this.prisma.$queryRaw `
                    SELECT DISTINCT ON ("metalType") "metalType"::text AS metal, "priceEur"::float8 AS close
                    FROM historic_spot_prices
                    WHERE ("recordedAt" AT TIME ZONE ${TZ})::date <= ${previous.to}::date
                    ORDER BY "metalType", "recordedAt" DESC`,
            ]);
            const days = [
                ...new Set(closes.map((c) => c.day.toISOString().slice(0, 10))),
            ];
            const spot = days.map((day) => {
                const row = {
                    day,
                    GOLD: null,
                    SILVER: null,
                    PLATINUM: null,
                    PALLADIUM: null,
                };
                for (const c of closes)
                    if (c.day.toISOString().slice(0, 10) === day)
                        row[c.metal] = c.close;
                return row;
            });
            const change = METALS.flatMap((metal) => {
                const series = closes.filter((c) => c.metal === metal);
                if (series.length < 2)
                    return [];
                return [
                    {
                        metal,
                        start: series[0].close,
                        end: series[series.length - 1].close,
                    },
                ];
            });
            const notes = [];
            if (history.length === 0) {
                notes.push({
                    chart: 'premiumHistory',
                    text: 'Needs backend: premium history starts with the first daily price snapshot.',
                });
            }
            return {
                period,
                kpis: METALS.map((metal) => kpi(`spot.${metal}`, `${metal[0]}${metal.slice(1).toLowerCase()} €/oz`, 'eur', closes.filter((c) => c.metal === metal).at(-1)?.close ??
                    null, prevCloses.find((c) => c.metal === metal)?.close ??
                    null)),
                notes,
                spot,
                change,
                premiums: products.map((p) => ({
                    productId: p.id,
                    name: p.name,
                    metal: p.metalType,
                    category: p.category,
                    premium: Number(p.spreadSell),
                    buyback: Number(p.spreadBuy),
                })),
                premiumHistory: history.map((h) => ({
                    day: h.day.toISOString().slice(0, 10),
                    metal: h.metal,
                    premium: h.premium,
                })),
                snapshotSince: history[0]?.first
                    ? history[0].first.toISOString().slice(0, 10)
                    : null,
                marketMode: {
                    weekend: mode?.weekend ?? false,
                    volatile: mode?.volatile ?? false,
                    shortage: mode?.shortage ?? false,
                    updatedBy: mode?.updatedBy ?? null,
                    updatedAt: mode?.updatedAt.toISOString() ?? null,
                },
            };
        });
    }
    sales(preset) {
        return this.cached('sales', preset, async (period) => {
            const { current, previous } = period;
            const totals = (from, to) => this.prisma.$queryRaw `
                SELECT sum(profit)::float8 AS profit,
                       (sum(profit) FILTER (WHERE receipt > 0) / nullif(sum(receipt) FILTER (WHERE receipt > 0), 0))::float8 AS margin,
                       count(*)::int AS trades
                FROM trades WHERE state = 'INVOICED' AND date BETWEEN ${from}::date AND ${to}::date`;
            const [[cur], [prev], byMonth, byBranch, byDay, topProducts, hours, typos,] = await Promise.all([
                totals(current.from, current.to),
                totals(previous.from, previous.to),
                this.prisma.$queryRaw `
                    SELECT to_char(date, 'YYYY-MM') AS month,
                           coalesce(sum(profit) FILTER (WHERE metal = 'GOLD'), 0)::float8 AS "goldProfit",
                           coalesce(sum(profit) FILTER (WHERE metal = 'SILVER'), 0)::float8 AS "silverProfit",
                           (sum(profit) FILTER (WHERE receipt > 0) / nullif(sum(receipt) FILTER (WHERE receipt > 0), 0))::float8 AS margin,
                           count(*)::int AS trades
                    FROM trades WHERE state = 'INVOICED' AND date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT coalesce(b.name, sb.name, t."branchCode", 'No branch') AS label, coalesce(sum(t.profit), 0)::float8 AS value
                    FROM trades t LEFT JOIN branches b ON b.id = t."branchId"
                        LEFT JOIN live_stock_branches sb ON sb.code = t."branchCode"
                    WHERE t.state = 'INVOICED' AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT date AS day, coalesce(sum(profit), 0)::float8 AS value
                    FROM trades WHERE state = 'INVOICED' AND date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT coalesce(p.name, t."productText") AS product, count(*)::int AS trades,
                           coalesce(sum(t.qty), 0)::int AS qty, coalesce(sum(t.receipt), 0)::float8 AS revenue,
                           (sum(t.profit) FILTER (WHERE t.receipt > 0) / nullif(sum(t.receipt) FILTER (WHERE t.receipt > 0), 0))::float8 AS margin
                    FROM trades t LEFT JOIN products p ON p.id = t."productId"
                    WHERE t.state = 'INVOICED' AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY revenue DESC LIMIT 10`,
                this.prisma.$queryRaw `
                    SELECT extract(dow FROM "createdAt" AT TIME ZONE ${TZ})::int AS dow,
                           extract(hour FROM "createdAt" AT TIME ZONE ${TZ})::int AS hour, count(*)::int AS n
                    FROM trades WHERE date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2`,
                this.prisma.$queryRaw `
                    SELECT count(*) FILTER (WHERE date < ${FIRST_REAL_TRADE_DATE}::date)::int AS n,
                           count(*) FILTER (WHERE state = 'INVOICED' AND "productId" IS NULL
                               AND date BETWEEN ${current.from}::date AND ${current.to}::date)::int AS unmatched
                    FROM trades`,
            ]);
            const notes = [];
            if (typos[0]?.n) {
                notes.push({
                    chart: 'byMonth',
                    text: `${typos[0].n} trade(s) on the tradesheet have an impossible date (before 2000), so they never appear in any period.`,
                });
            }
            if (typos[0]?.unmatched) {
                notes.push({
                    chart: 'topProducts',
                    text: `${typos[0].unmatched} invoiced trade(s) are not matched to a product yet and appear under the name typed on the sheet.`,
                });
            }
            if (byMonth.some((m) => m.month >= '2026-02' &&
                m.month <= '2026-06' &&
                m.silverProfit === 0)) {
                notes.push({
                    chart: 'byMonth',
                    text: 'Silver rows are missing from the tradesheet for February to June 2026.',
                });
            }
            return {
                period,
                kpis: [
                    kpi('profit', 'Gross profit', 'eur', cur?.profit, prev?.profit),
                    kpi('margin', 'Margin', 'pct', cur?.margin, prev?.margin, 'profit ÷ receipts, invoiced trades'),
                    kpi('trades', 'Invoiced trades', 'count', cur?.trades, prev?.trades),
                    kpi('perTrade', 'Profit per trade', 'eur', cur?.trades ? (cur.profit ?? 0) / cur.trades : null, prev?.trades ? (prev.profit ?? 0) / prev.trades : null),
                ],
                notes,
                byMonth,
                byBranch,
                byDay: byDay.map((d) => ({
                    day: d.day.toISOString().slice(0, 10),
                    value: d.value,
                })),
                topProducts,
                tradeHours: (0, analytics_shape_1.fillHeat)(hours),
            };
        });
    }
    orders(preset) {
        return this.cached('orders', preset, async (period) => {
            const { current, previous } = period;
            const quoteRate = (from, to) => this.prisma
                .$queryRaw `
                SELECT (count(*) FILTER (WHERE status = 'INVOICED')::float8 / nullif(count(*), 0)) AS rate, count(*)::int AS quotes
                FROM quotes WHERE date BETWEEN ${from}::date AND ${to}::date`;
            const [states, items, events, [qCur], [qPrev]] = await Promise.all([
                this.prisma.$queryRaw `
                    SELECT state::text AS label, count(*)::int AS value FROM trades
                    WHERE date BETWEEN ${current.from}::date AND ${current.to}::date GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT status::text AS label, count(*)::int AS value FROM customer_order_items GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT e."tradeId", t.reference, e.step::text AS step, e.at, t.collected
                    FROM order_events e JOIN trades t ON t.id = e."tradeId"
                    WHERE e.at >= ${previous.from}::date - interval '1 year'
                    ORDER BY e.at`,
                quoteRate(current.from, current.to),
                quoteRate(previous.from, previous.to),
            ]);
            const inPeriod = events.filter((e) => {
                const day = dublinToday(e.at);
                return day >= current.from && day <= current.to;
            });
            const { stepHours, flow } = (0, analytics_shape_1.stepTransitions)(inPeriod);
            const waiting = (0, analytics_shape_1.waitingByStep)(events.filter((e) => !e.collected), new Date());
            const notes = [];
            if (events.length < 50) {
                notes.push({
                    chart: 'stepHours',
                    text: `Step times are based on ${events.length} recorded steps so far; they firm up as more orders are tracked.`,
                });
            }
            return {
                period,
                kpis: [
                    kpi('quoteConversion', 'Quotes → invoiced', 'pct', qCur?.rate, qPrev?.rate, `${qCur?.quotes ?? 0} quotes`),
                    kpi('openOrders', 'Open orders', 'count', waiting.reduce((a, w) => a + w.orders.length, 0), null),
                    kpi('bagged', 'Items allocated', 'count', items
                        .filter((i) => i.label === 'BAGGED' ||
                        i.label === 'ALLOCATED')
                        .reduce((a, i) => a + i.value, 0), null, 'waiting for collection'),
                    kpi('orderedToArrived', 'Ordered → arrived', 'hours', stepHours.find((h) => h.from === 'ORDERED' && h.to === 'ARRIVED')?.hours ?? null, null, 'average'),
                ],
                notes,
                tradeStates: states,
                orderItemStatus: items,
                stepHours,
                flow,
                waiting,
            };
        });
    }
    inventory(preset) {
        return this.cached('inventory', preset, async (period) => {
            const { current } = period;
            const [byBranch, tree, low, moves, lineCount] = await Promise.all([
                this.prisma.$queryRaw `
                    SELECT b.name AS branch,
                           coalesce(sum(l.qty) FILTER (WHERE l.metal = 'GOLD'), 0)::int AS gold,
                           coalesce(sum(l.qty) FILTER (WHERE l.metal = 'SILVER'), 0)::int AS silver
                    FROM live_stock_branches b LEFT JOIN live_stock_lines l ON l."branchCode" = b.code
                    GROUP BY b.name ORDER BY b.name`,
                this.prisma.$queryRaw `
                    SELECT metal::text AS metal, family, sum(qty)::int AS qty FROM live_stock_lines
                    GROUP BY 1, 2 HAVING sum(qty) > 0 ORDER BY 3 DESC`,
                this.prisma.$queryRaw `
                    SELECT b.name AS branch, trim(l.family || ' ' || l.variant) AS product, l.qty,
                           coalesce(l."lowThreshold", 5) AS threshold
                    FROM live_stock_lines l JOIN live_stock_branches b ON b.code = l."branchCode"
                    WHERE l.qty <= coalesce(l."lowThreshold", 5) ORDER BY l.qty, b.name`,
                this.prisma.$queryRaw `
                    SELECT (at AT TIME ZONE ${TZ})::date AS day,
                           coalesce(sum(delta) FILTER (WHERE delta > 0), 0)::int AS "in",
                           coalesce(-sum(delta) FILTER (WHERE delta < 0), 0)::int AS "out",
                           (SELECT min(at) FROM live_stock_movements) AS first
                    FROM live_stock_movements
                    WHERE (at AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT count(*)::int AS n FROM live_stock_lines`,
            ]);
            const pieces = byBranch.reduce((a, b) => a + b.gold + b.silver, 0);
            const since = moves[0]?.first
                ? moves[0].first.toISOString().slice(0, 10)
                : null;
            const notes = [];
            if (since && since > current.from) {
                notes.push({
                    chart: 'movementsByDay',
                    text: `Stock movements are recorded from ${since}; earlier days have none.`,
                });
            }
            return {
                period,
                kpis: [
                    kpi('pieces', 'Pieces in stock', 'count', pieces, null, 'right now'),
                    kpi('lines', 'Lines tracked', 'count', lineCount[0]?.n ?? 0, null),
                    kpi('low', 'Low', 'count', low.filter((l) => l.qty > 0).length, null, 'at or under the line’s threshold'),
                    kpi('out', 'Out', 'count', low.filter((l) => l.qty <= 0).length, null),
                ],
                notes,
                byBranch,
                tree,
                low,
                movementsByDay: moves.map((m) => ({
                    day: m.day.toISOString().slice(0, 10),
                    in: m.in,
                    out: m.out,
                })),
                movementsSince: since,
            };
        });
    }
    customers(preset) {
        return this.cached('customers', preset, async (period) => {
            const { current, previous } = period;
            const totals = (from, to) => this.prisma.$queryRaw `
                SELECT sum(total)::float8 AS total, count(*)::int AS invoices FROM zoho_invoices
                WHERE status IS DISTINCT FROM 'Void' AND date BETWEEN ${from}::date AND ${to}::date`;
            const [[cur], [prev], byMonth, status, top, byDay, [last]] = await Promise.all([
                totals(current.from, current.to),
                totals(previous.from, previous.to),
                this.prisma.$queryRaw `
                    SELECT to_char(date, 'YYYY-MM') AS month, coalesce(sum(total), 0)::float8 AS total, count(*)::int AS invoices
                    FROM zoho_invoices WHERE status IS DISTINCT FROM 'Void' AND date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT coalesce(status, 'Unknown') AS label, count(*)::int AS value FROM zoho_invoices GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT c.name AS label, sum(i.total)::float8 AS value
                    FROM zoho_invoices i JOIN customers c ON c.id = i."customerId"
                    WHERE i.status IS DISTINCT FROM 'Void' AND i.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY c.name ORDER BY 2 DESC LIMIT 8`,
                this.prisma.$queryRaw `
                    SELECT date AS day, sum(total)::float8 AS value FROM zoho_invoices
                    WHERE status IS DISTINCT FROM 'Void' AND date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT max(date) AS until, count(*) FILTER (WHERE status = 'Overdue')::int AS overdue FROM zoho_invoices`,
            ]);
            const until = last?.until
                ? last.until.toISOString().slice(0, 10)
                : null;
            const notes = [];
            if (until && until < current.to) {
                notes.push({
                    chart: 'byMonth',
                    text: `Invoices are imported from Zoho up to ${until}; later invoices are in Business Central and not imported yet.`,
                });
            }
            return {
                period,
                kpis: [
                    kpi('invoiced', 'Invoiced', 'eur', cur?.total, prev?.total),
                    kpi('invoices', 'Invoices', 'count', cur?.invoices, prev?.invoices),
                    kpi('average', 'Average invoice', 'eur', cur?.invoices ? (cur.total ?? 0) / cur.invoices : null, prev?.invoices
                        ? (prev.total ?? 0) / prev.invoices
                        : null),
                    kpi('overdue', 'Overdue', 'count', last?.overdue ?? 0, null, 'all time'),
                ],
                notes,
                byMonth,
                status,
                topCustomers: top,
                byDay: byDay.map((d) => ({
                    day: d.day.toISOString().slice(0, 10),
                    value: d.value,
                })),
                invoicesUntil: until,
            };
        });
    }
    chatbot(preset) {
        return this.cached('chatbot', preset, async (period) => {
            const { current, previous } = period;
            const totals = (from, to) => this.prisma.$queryRaw `
                SELECT count(*)::int AS questions,
                       (count(*) FILTER (WHERE status = 'answered')::float8 / nullif(count(*), 0)) AS answered,
                       (avg("latencyMs") FILTER (WHERE status = 'answered') / 1000)::float8 AS seconds,
                       (sum("costMicros") / 1e6)::float8 AS cost
                FROM ai_question_logs WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date`;
            const [[cur], [prev], byDay, outcome, byMode, latency, hours, [fb], recent,] = await Promise.all([
                totals(current.from, current.to),
                totals(previous.from, previous.to),
                this.prisma.$queryRaw `
                    SELECT ("createdAt" AT TIME ZONE ${TZ})::date AS day, count(*)::int AS value FROM ai_question_logs
                    WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT status AS label, count(*)::int AS value FROM ai_question_logs
                    WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT mode AS label, count(*)::int AS value FROM ai_question_logs
                    WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT mode AS label, (avg("latencyMs") / 1000)::float8 AS value FROM ai_question_logs
                    WHERE status = 'answered' AND ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `
                    SELECT extract(dow FROM "createdAt" AT TIME ZONE ${TZ})::int AS dow,
                           extract(hour FROM "createdAt" AT TIME ZONE ${TZ})::int AS hour, count(*)::int AS n
                    FROM ai_question_logs
                    WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2`,
                this.prisma.$queryRaw `
                    SELECT count(*) FILTER (WHERE helpful)::int AS helpful, count(*) FILTER (WHERE NOT helpful)::int AS "notHelpful",
                           (SELECT min("createdAt") FROM ai_feedback) AS since
                    FROM ai_feedback
                    WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date`,
                this.prisma.aiQuestionLog.findMany({
                    orderBy: { createdAt: 'desc' },
                    take: 8,
                    select: {
                        createdAt: true,
                        question: true,
                        mode: true,
                        status: true,
                        latencyMs: true,
                    },
                }),
            ]);
            const notes = [];
            if (!fb?.since) {
                notes.push({
                    chart: 'feedback',
                    text: 'Needs backend: thumbs up or down are counted from the day the buttons go live.',
                });
            }
            return {
                period,
                kpis: [
                    kpi('questions', 'Questions', 'count', cur?.questions, prev?.questions),
                    kpi('answered', 'Answered', 'pct', cur?.answered, prev?.answered),
                    kpi('seconds', 'Average answer time', 'seconds', cur?.seconds, prev?.seconds),
                    kpi('cost', 'Cost', 'eur', cur?.cost, prev?.cost, 'model usage, USD billed ≈ EUR'),
                ],
                notes,
                byDay: byDay.map((d) => ({
                    day: d.day.toISOString().slice(0, 10),
                    value: d.value,
                })),
                outcome,
                byMode,
                latencyByMode: latency,
                hours: (0, analytics_shape_1.fillHeat)(hours),
                feedback: {
                    helpful: fb?.helpful ?? 0,
                    notHelpful: fb?.notHelpful ?? 0,
                    since: fb?.since
                        ? fb.since.toISOString().slice(0, 10)
                        : null,
                },
                recent: recent.map((r) => ({
                    at: r.createdAt.toISOString(),
                    text: r.mode === 'procedures'
                        ? r.question
                        : `${r.mode === 'email' ? 'Email' : 'WhatsApp'} reply request, ${r.question.length} characters`,
                    status: r.status,
                    seconds: Math.round(r.latencyMs / 100) / 10,
                })),
            };
        });
    }
    ops(preset) {
        return this.cached('ops', preset, async (period) => {
            const { current, previous } = period;
            const feed = (from, to) => this.prisma.$queryRaw `
                SELECT (count(*) FILTER (WHERE success)::float8 / nullif(count(*), 0)) AS rate,
                       avg("durationMs") FILTER (WHERE success)::float8 AS ms,
                       count(*) FILTER (WHERE NOT success)::int AS failed
                FROM fetch_attempts WHERE ("attemptedAt" AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date`;
            const imports = (from, to) => this.prisma.$queryRaw `
                SELECT count(*)::int AS n FROM import_batches
                WHERE ("importedAt" AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date`;
            const [[cur], [prev], failures, byDay, recent, byKind, [iCur], [iPrev],] = await Promise.all([
                feed(current.from, current.to),
                feed(previous.from, previous.to),
                this.prisma.$queryRaw `
                    SELECT extract(dow FROM "attemptedAt" AT TIME ZONE ${TZ})::int AS dow,
                           extract(hour FROM "attemptedAt" AT TIME ZONE ${TZ})::int AS hour, count(*)::int AS n
                    FROM fetch_attempts WHERE NOT success
                      AND ("attemptedAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2`,
                this.prisma.$queryRaw `
                    SELECT ("attemptedAt" AT TIME ZONE ${TZ})::date AS day,
                           count(*) FILTER (WHERE success)::int AS ok, count(*) FILTER (WHERE NOT success)::int AS failed
                    FROM fetch_attempts
                    WHERE ("attemptedAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.importBatch.findMany({
                    orderBy: { importedAt: 'desc' },
                    take: 8,
                    select: {
                        importedAt: true,
                        kind: true,
                        fileName: true,
                        importedBy: true,
                        status: true,
                    },
                }),
                this.prisma.$queryRaw `
                    SELECT kind AS label, count(*)::int AS value FROM import_batches
                    WHERE ("importedAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC`,
                imports(current.from, current.to),
                imports(previous.from, previous.to),
            ]);
            const heat = (0, analytics_shape_1.fillHeat)(failures);
            const total = heat.reduce((a, c) => a + c.value, 0);
            const overnight = heat
                .filter((c) => c.hour < 2)
                .reduce((a, c) => a + c.value, 0);
            const notes = [];
            if (total > 0 && overnight / total > 0.5) {
                notes.push({
                    chart: 'feedFailures',
                    text: `${overnight} of ${total} failed fetches were between 00:00 and 02:00: the price feed's nightly gap, not an outage.`,
                });
            }
            return {
                period,
                kpis: [
                    kpi('feedRate', 'Price feed success', 'pct', cur?.rate, prev?.rate),
                    kpi('feedMs', 'Average fetch', 'ms', cur?.ms, prev?.ms),
                    kpi('feedFailed', 'Failed fetches', 'count', cur?.failed, prev?.failed),
                    kpi('imports', 'Imports', 'count', iCur?.n, iPrev?.n),
                ],
                notes,
                feedFailures: heat,
                feedByDay: byDay.map((d) => ({
                    day: d.day.toISOString().slice(0, 10),
                    ok: d.ok,
                    failed: d.failed,
                })),
                imports: recent.map((r) => ({
                    at: r.importedAt.toISOString(),
                    kind: r.kind,
                    file: r.fileName,
                    by: r.importedBy,
                    status: r.status,
                })),
                importsByKind: byKind,
            };
        });
    }
    static FIGURES = client_1.Prisma.sql `
        coalesce(sum(t.profit), 0)::float8 AS profit,
        coalesce(sum(t.receipt) FILTER (WHERE t.state = 'INVOICED'), 0)::float8 AS invoiced,
        coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0), 0)::float8 AS receipts,
        coalesce(sum(t.cost), 0)::float8 AS costs,
        coalesce(sum(t."vatDue"), 0)::float8 AS vat,
        coalesce(sum(t."netHedging"), 0)::float8 AS hedging,
        coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0 AND t.cost IS NULL), 0)::float8 AS "notCosted",
        coalesce(sum(t.profit) FILTER (WHERE t.receipt > 0), 0)::float8 AS "marginProfit",
        coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0 AND t.profit IS NOT NULL), 0)::float8 AS "marginReceipts"`;
    money(preset) {
        return this.cached('money', preset, async (period) => {
            const { current, previous } = period;
            const today = dublinToday();
            const monthStart = `${today.slice(0, 7)}-01`;
            const F = AnalyticsService_1.FIGURES;
            const live = client_1.Prisma.sql `t."missingFromImport" = false AND t.date >= ${FIRST_REAL_TRADE_DATE}::date`;
            const linked = client_1.Prisma.sql `EXISTS (SELECT 1 FROM entity_links l WHERE l.status = 'CONFIRMED' AND l."toTable" = 'trades'
                AND l."linkType" IN ('invoice_line_trade', 'bc_trade') AND l."toKey" = 'T|' || t."referenceKey" || '|' || t.occurrence)`;
            const [months, days, calendar, products, quoteRows, sheet, zoho, bc, top, status, untilRows, branches, totals, prevTotals,] = await Promise.all([
                this.prisma.$queryRaw `
                    SELECT to_char(t.date, 'YYYY-MM') AS month, coalesce(t."branchCode", 'Other') AS branch, t.metal::text AS metal, ${F}
                    FROM trades t WHERE ${live} AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2, 3 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT to_char(t.date, 'YYYY-MM-DD') AS day, coalesce(t."branchCode", 'Other') AS branch, t.metal::text AS metal, ${F}
                    FROM trades t WHERE ${live} AND t.date BETWEEN ${monthStart}::date AND ${today}::date
                    GROUP BY 1, 2, 3 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT to_char(t.date, 'YYYY-MM-DD') AS day, coalesce(sum(t.profit), 0)::float8 AS profit,
                           coalesce(sum(t.receipt) FILTER (WHERE t.state = 'INVOICED'), 0)::float8 AS invoiced
                    FROM trades t WHERE ${live} AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT coalesce(p.name, t."productText") AS product, t.metal::text AS metal,
                           max(p.weight)::float8 AS weight, max(p.category::text) AS category, count(*)::int AS trades,
                           coalesce(sum(t.qty), 0)::int AS qty, coalesce(sum(t.receipt), 0)::float8 AS receipts,
                           coalesce(sum(t.profit), 0)::float8 AS profit,
                           coalesce(sum(t.profit) FILTER (WHERE t.receipt > 0), 0)::float8 AS "marginProfit",
                           coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0 AND t.profit IS NOT NULL), 0)::float8 AS "marginReceipts"
                    FROM trades t LEFT JOIN products p ON p.id = t."productId"
                    WHERE ${live} AND t.receipt > 0 AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2 ORDER BY receipts DESC LIMIT 60`,
                this.prisma.$queryRaw `
                    SELECT lower(btrim(t.client)) AS client, to_char(t.date, 'YYYY-MM-DD') AS day, (t.state = 'QUOTE') AS quote
                    FROM trades t WHERE ${live} AND (t.state = 'QUOTE' OR t.receipt > 0)
                      AND t.date BETWEEN (${current.from}::date - ${shared_types_1.QUOTE_LINK_DAYS}::int) AND (${current.to}::date + ${shared_types_1.QUOTE_LINK_DAYS}::int)
                    GROUP BY 1, 2, 3`,
                this.prisma.$queryRaw `
                    SELECT to_char(t.date, 'YYYY-MM') AS month,
                           coalesce(sum(t.receipt) FILTER (WHERE ${linked}), 0)::float8 AS matched,
                           coalesce(sum(t.receipt) FILTER (WHERE NOT ${linked}), 0)::float8 AS "sheetOnly",
                           count(*) FILTER (WHERE ${linked})::int AS "matchedRows",
                           count(*) FILTER (WHERE NOT ${linked})::int AS "sheetOnlyRows"
                    FROM trades t WHERE ${live} AND t.state = 'INVOICED' AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1`,
                this.prisma.$queryRaw `
                    SELECT to_char(i.date, 'YYYY-MM') AS month, coalesce(sum(i.total), 0)::float8 AS amount, count(*)::int AS docs
                    FROM zoho_invoices i
                    WHERE i."missingFromImport" = false AND i.status IS DISTINCT FROM 'Void' AND i.status IS DISTINCT FROM 'Draft'
                      AND i.date BETWEEN ${current.from}::date AND ${current.to}::date
                      AND NOT EXISTS (SELECT 1 FROM entity_links l WHERE l.status = 'CONFIRMED' AND l."linkType" = 'invoice_line_trade'
                                      AND l."fromKey" LIKE 'IL|' || i."sourceKey" || '|%')
                    GROUP BY 1`,
                this.prisma.$queryRaw `
                    SELECT to_char(d.day, 'YYYY-MM') AS month, coalesce(sum(d.amount), 0)::float8 AS amount, count(*)::int AS docs
                    FROM (SELECT e."documentNo", min(e."postingDate") AS day, sum(e."salesAmount") AS amount
                          FROM bc_ledger_entries e
                          WHERE e."entryType" = 'Sale' AND e."documentType" = 'Sales Shipment' AND e."missingFromImport" = false
                          GROUP BY 1) d
                    WHERE d.day BETWEEN ${current.from}::date AND ${current.to}::date
                      AND NOT EXISTS (SELECT 1 FROM entity_links l WHERE l.status = 'CONFIRMED' AND l."linkType" = 'bc_trade'
                                      AND l."fromTable" = 'bc_shipments' AND l."fromKey" = d."documentNo")
                    GROUP BY 1`,
                this.prisma.$queryRaw `
                    SELECT coalesce(c.name, t.client) AS label, sum(t.receipt)::float8 AS value
                    FROM trades t LEFT JOIN customers c ON c.id = t."customerId"
                    WHERE ${live} AND t.receipt > 0 AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
                this.prisma.$queryRaw `
                    SELECT coalesce(status, 'Unknown') AS label, count(*)::int AS value FROM zoho_invoices GROUP BY 1 ORDER BY 2 DESC`,
                this.prisma.$queryRaw `SELECT max(date) AS until FROM zoho_invoices`,
                this.prisma.$queryRaw `
                    SELECT DISTINCT "branchCode" AS branch FROM trades WHERE "branchCode" IS NOT NULL ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT ${F}, count(*) FILTER (WHERE t.receipt > 0)::int AS trades
                    FROM trades t WHERE ${live} AND t.date BETWEEN ${current.from}::date AND ${current.to}::date`,
                this.prisma.$queryRaw `
                    SELECT ${F}, count(*) FILTER (WHERE t.receipt > 0)::int AS trades
                    FROM trades t WHERE ${live} AND t.date BETWEEN ${previous.from}::date AND ${previous.to}::date`,
            ]);
            const quotes = quoteEpisodes(quoteRows, current.from, current.to, today);
            const bookMonths = new Map();
            const book = (month) => {
                if (!bookMonths.has(month)) {
                    bookMonths.set(month, {
                        month,
                        matched: 0,
                        sheetOnly: 0,
                        booksOnly: 0,
                        matchedRows: 0,
                        sheetOnlyRows: 0,
                        booksOnlyDocs: 0,
                    });
                }
                return bookMonths.get(month);
            };
            sheet.forEach((r) => Object.assign(book(r.month), {
                matched: r.matched,
                sheetOnly: r.sheetOnly,
                matchedRows: r.matchedRows,
                sheetOnlyRows: r.sheetOnlyRows,
            }));
            [...zoho, ...bc].forEach((r) => {
                const b = book(r.month);
                b.booksOnly += r.amount;
                b.booksOnlyDocs += r.docs;
            });
            const until = untilRows;
            const cur = totals[0];
            const prev = prevTotals[0];
            const margin = (f) => f && f.marginReceipts > 0
                ? f.marginProfit / f.marginReceipts
                : null;
            const notes = [];
            if (until[0]?.until) {
                notes.push({
                    chart: 'books',
                    text: `Zoho invoices run to ${until[0].until.toISOString().slice(0, 10)}; BC sales are imported from 1 Sept 2026, so August BC sales show as sheet only until a BC import covers August.`,
                });
            }
            return {
                period,
                kpis: [
                    kpi('profit', 'Gross profit', 'eur', cur?.profit, prev?.profit),
                    kpi('receipts', 'Receipts', 'eur', cur?.receipts, prev?.receipts),
                    kpi('margin', 'Margin', 'pct', margin(cur), margin(prev), 'profit ÷ receipts'),
                    kpi('trades', 'Paid trades', 'count', cur?.trades, prev?.trades),
                ],
                notes,
                months,
                days,
                calendar,
                products,
                quotes,
                books: [...bookMonths.values()].sort((a, b) => a.month.localeCompare(b.month)),
                topCustomers: top,
                invoiceStatus: status,
                invoicesUntil: until[0]?.until
                    ? until[0].until.toISOString().slice(0, 10)
                    : null,
                branches: branches.map((b) => b.branch),
            };
        });
    }
    stockExtra(preset) {
        return this.cached('stockx', preset, async (period) => {
            const { current } = period;
            const [held, statesByMonth, lines, premiumCharged] = await Promise.all([
                this.prisma.$queryRaw `
                    SELECT to_char(date, 'YYYY-MM-DD') AS day, count(*)::int AS trades, coalesce(sum(receipt), 0)::float8 AS receipts
                    FROM trades WHERE "missingFromImport" = false AND collected = false AND receipt > 0 AND date >= ${FIRST_REAL_TRADE_DATE}::date
                    GROUP BY 1 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT to_char(date, 'YYYY-MM') AS month, state::text AS state, count(*)::int AS trades
                    FROM trades WHERE "missingFromImport" = false AND date BETWEEN ${current.from}::date AND ${current.to}::date
                    GROUP BY 1, 2 ORDER BY 1`,
                this.prisma.$queryRaw `
                    SELECT metal::text AS metal, kind::text AS kind, family, variant, sum(qty)::int AS qty
                    FROM live_stock_lines GROUP BY 1, 2, 3, 4 HAVING sum(qty) > 0`,
                this.prisma.$queryRaw `
                    SELECT to_char(date_trunc('week', t.date), 'YYYY-MM-DD') AS week, t.metal::text AS metal,
                           (percentile_cont(0.5) WITHIN GROUP (ORDER BY (t.receipt - coalesce(t."vatDue", 0)) / (t.qty * t.spot * p.weight / 31.1034768) - 1))::float8 AS median,
                           count(*)::int AS trades
                    FROM trades t JOIN products p ON p.id = t."productId"
                    WHERE t."missingFromImport" = false AND t.state = 'INVOICED' AND t.metal = 'GOLD'
                      AND t.receipt > 0 AND t.qty > 0 AND t.spot > 0 AND p.weight > 0
                      AND t.date BETWEEN ${current.from}::date AND ${current.to}::date
                      AND (t.receipt - coalesce(t."vatDue", 0)) / (t.qty * t.spot * p.weight / 31.1034768) - 1 BETWEEN -0.2 AND 1
                    GROUP BY 1, 2 HAVING count(*) >= 3 ORDER BY 1`,
            ]);
            return {
                period,
                kpis: [],
                notes: [],
                held,
                statesByMonth,
                lines,
                premiumCharged,
                today: dublinToday(),
            };
        });
    }
    tokens(preset) {
        return this.cached('tokens', preset, async (period) => {
            const { current } = period;
            const byDay = await this.prisma.$queryRaw `
                SELECT to_char(("createdAt" AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS day,
                       coalesce(sum("inputTokens"), 0)::int AS input, coalesce(sum("cachedInputTokens"), 0)::int AS "cachedInput",
                       coalesce(sum("outputTokens"), 0)::int AS output, (coalesce(sum("costMicros"), 0) / 1e6)::float8 AS "costUsd"
                FROM ai_question_logs WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date
                GROUP BY 1 ORDER BY 1`;
            const costUsd = byDay.reduce((a, d) => a + d.costUsd, 0);
            const tokens = byDay.reduce((a, d) => a + d.input + d.cachedInput + d.output, 0);
            const [n] = await this.prisma.$queryRaw `
                SELECT count(*)::int AS n FROM ai_question_logs
                WHERE ("createdAt" AT TIME ZONE ${TZ})::date BETWEEN ${current.from}::date AND ${current.to}::date`;
            return {
                period,
                kpis: [kpi('tokens', 'Tokens', 'count', tokens, null)],
                notes: [],
                byDay,
                costUsd,
                questions: n?.n ?? 0,
            };
        });
    }
};
exports.AnalyticsService = AnalyticsService;
exports.AnalyticsService = AnalyticsService = AnalyticsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        redis_service_1.RedisService])
], AnalyticsService);
function quoteEpisodes(rows, from, to, today) {
    const DAY = 86_400_000;
    const t = (d) => Date.parse(`${d}T00:00:00Z`);
    const byClient = new Map();
    for (const r of rows) {
        if (!r.client)
            continue;
        const c = byClient.get(r.client) ?? { quotes: [], paid: [] };
        (r.quote ? c.quotes : c.paid).push(t(r.day));
        byClient.set(r.client, c);
    }
    const months = new Map();
    const add = (start, converted, open) => {
        const day = new Date(start).toISOString().slice(0, 10);
        if (day < from || day > to)
            return;
        const month = day.slice(0, 7);
        const m = months.get(month) ?? {
            month,
            quotes: 0,
            converted: 0,
            open: 0,
        };
        m.quotes += 1;
        if (converted)
            m.converted += 1;
        else if (open)
            m.open += 1;
        months.set(month, m);
    };
    const now = t(today);
    const span = shared_types_1.QUOTE_LINK_DAYS * DAY;
    for (const { quotes, paid } of byClient.values()) {
        quotes.sort((a, b) => a - b);
        const paidDays = [...new Set(paid)].sort((a, b) => a - b);
        const used = new Set();
        let i = 0;
        while (i < quotes.length) {
            const start = quotes[i];
            let last = start;
            while (i + 1 < quotes.length && quotes[i + 1] - last <= span)
                last = quotes[++i];
            i++;
            const pay = paidDays.find((d) => d >= start && d <= last + span && !used.has(d));
            if (pay !== undefined)
                used.add(pay);
            add(start, pay !== undefined, pay === undefined && now - last < span);
        }
        for (const d of paidDays)
            if (!used.has(d))
                add(d, true, false);
    }
    return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}
//# sourceMappingURL=analytics.service.js.map