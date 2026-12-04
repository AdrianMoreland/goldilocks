"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.actionForRoute = actionForRoute;
exports.detailFromParams = detailFromParams;
const RULES = [
    { test: /preview/, area: 'other', action: '' },
    {
        test: /^\w+ \/(orders|sheet-tasks)\//,
        area: 'orders',
        action: 'order.update',
    },
    { test: /^POST \/handover$/, area: 'orders', action: 'handover.create' },
    {
        test: /^POST \/customer-orders\/import$/,
        area: 'customer-orders',
        action: 'import.run',
    },
    {
        test: /^POST \/customer-orders$/,
        area: 'customer-orders',
        action: 'customer-order.create',
    },
    {
        test: /^\w+ \/customer-orders\//,
        area: 'customer-orders',
        action: 'customer-order.update',
    },
    {
        test: /^\w+ \/products\/admin\/products|^DELETE \/products\//,
        area: 'pricing',
        action: 'product.update',
    },
    {
        test: /^PUT \/market-mode/,
        area: 'dashboard',
        action: 'market-mode.set',
    },
    {
        test: /^POST \/(imports|tradesheet-import)\/.*commit$/,
        area: 'import',
        action: 'import.run',
    },
    { test: /^\w+ \/stocktake/, area: 'stocktake', action: 'stocktake.update' },
    {
        test: /^\w+ \/knowledge\/documents/,
        area: 'knowledge',
        action: 'kb.edit',
    },
    {
        test: /^POST \/live-stock\/sheet\/apply$|^POST \/live-stock\/baseline$/,
        area: 'inventory',
        action: 'live-stock.paste',
    },
    {
        test: /^\w+ \/live-stock\//,
        area: 'inventory',
        action: 'live-stock.update',
    },
];
function actionForRoute(method, route) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
        return null;
    const key = `${method} ${route.replace(/\/+$/, '')}`;
    const rule = RULES.find((r) => r.test.test(key));
    if (!rule || !rule.action)
        return null;
    return { area: rule.area, action: rule.action };
}
function detailFromParams(params) {
    if (!params)
        return undefined;
    const ids = Object.values(params).filter((v) => typeof v === 'string' && v.length > 0 && v.length <= 40);
    return ids.length
        ? ids.map((v) => (/^\d+$/.test(v) ? `#${v}` : v)).join(' · ')
        : undefined;
}
//# sourceMappingURL=activity-routes.js.map