import {
    ANY_PERMISSION_KEY,
    PERMISSION_KEY,
} from '../../common/decorators/permission.decorator';
import { AnalyticsController } from './analytics.controller';

const proto = AnalyticsController.prototype as unknown as Record<
    string,
    () => void
>;
const permissionOf = (route: string) =>
    Reflect.getMetadata(PERMISSION_KEY, proto[route]) as unknown;
const rolesOf = (route: string) =>
    Reflect.getMetadata('roles', proto[route]) as unknown;

describe('AnalyticsController permissions', () => {
    it.each([
        ['spot', 'analytics.market'],
        ['sales', 'analytics.trade'],
        ['orders', 'analytics.trade'],
        ['customers', 'analytics.trade'],
        ['inventory', 'analytics.stock'],
        ['ai', 'assistant.usage'],
        ['aiRatings', 'assistant.usage'],
        ['money', 'analytics.trade'],
        ['tokens', 'assistant.usage'],
        ['getHeldCutoff', 'analytics.trade'],
    ])('%s needs %s', (route, key) => {
        expect(permissionOf(route)).toEqual(key);
    });

    it.each(['ops', 'saveHeldCutoff'])('%s is admin-only', (route) => {
        expect(rolesOf(route)).toEqual(['admin']);
        expect(permissionOf(route)).toBeUndefined();
    });

    it('stockExtra is readable with any of trade, market or stock, and still needs the Analytics page', () => {
        expect(
            Reflect.getMetadata(ANY_PERMISSION_KEY, proto['stockExtra']),
        ).toEqual(['analytics.trade', 'analytics.market', 'analytics.stock']);
        expect(permissionOf('stockExtra')).toEqual('page.analytics');
    });
});
