import { actionForRoute, detailFromParams } from './activity-routes';

describe('actionForRoute', () => {
    it.each([
        ['PATCH', '/customer-orders/:id', 'customer-order.update'],
        ['POST', '/customer-orders', 'customer-order.create'],
        ['POST', '/customer-orders/import', 'import.run'],
        ['POST', '/orders/:id/steps/:step', 'order.update'],
        ['POST', '/sheet-tasks/:id/done', 'order.update'],
        ['POST', '/handover', 'handover.create'],
        ['PATCH', '/products/admin/products/:id', 'product.update'],
        ['PUT', '/market-mode', 'market-mode.set'],
        ['POST', '/imports/workbook/commit', 'import.run'],
        ['POST', '/tradesheet-import/commit', 'import.run'],
        ['PATCH', '/stocktake/:id/lines/:lineId', 'stocktake.update'],
        ['PATCH', '/knowledge/documents/:slug', 'kb.edit'],
        ['POST', '/live-stock/sheet/apply', 'live-stock.paste'],
        ['POST', '/live-stock/lines/:id/adjust', 'live-stock.update'],
    ])('%s %s is %s', (method, route, action) => {
        expect(actionForRoute(method, route)?.action).toBe(action);
    });

    it('ignores reads, previews and routes that mean nothing to a person', () => {
        expect(actionForRoute('GET', '/customer-orders/:id')).toBeNull();
        expect(actionForRoute('POST', '/imports/workbook/preview')).toBeNull();
        expect(actionForRoute('POST', '/tradesheet-import/preview')).toBeNull();
        expect(actionForRoute('POST', '/activity')).toBeNull();
        expect(actionForRoute('POST', '/ai/ask')).toBeNull();
    });
});

describe('detailFromParams', () => {
    it('labels numeric ids with # and keeps short slugs', () => {
        expect(detailFromParams({ id: '42' })).toBe('#42');
        expect(detailFromParams({ slug: 'cash-handling' })).toBe(
            'cash-handling',
        );
        expect(detailFromParams({ id: '7', step: 'arrived' })).toBe(
            '#7 · arrived',
        );
    });
    it('returns nothing without params', () => {
        expect(detailFromParams(undefined)).toBeUndefined();
        expect(detailFromParams({})).toBeUndefined();
    });
});
