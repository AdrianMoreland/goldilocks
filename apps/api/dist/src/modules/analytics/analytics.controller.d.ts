import type { ChatbotAnalytics, HeldCutoff, MoneyAnalytics, StockExtraAnalytics, TokenAnalytics, CustomersAnalytics, InventoryAnalytics, OpsAnalytics, OrdersAnalytics, PricingAnalytics, SalesAnalytics } from '@goldilocks/shared-types';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { AnalyticsQueryDto, HeldCutoffDto } from '../../common/dto/dtos';
import { AnalyticsService } from './analytics.service';
import { PermissionsService } from '../permissions/permissions.service';
import { HeldCutoffService } from './held-cutoff.service';
export declare class AnalyticsController {
    private readonly analytics;
    private readonly heldCutoff;
    private readonly permissions;
    constructor(analytics: AnalyticsService, heldCutoff: HeldCutoffService, permissions: PermissionsService);
    spot({ preset }: AnalyticsQueryDto): Promise<PricingAnalytics>;
    sales({ preset }: AnalyticsQueryDto): Promise<SalesAnalytics>;
    orders({ preset }: AnalyticsQueryDto): Promise<OrdersAnalytics>;
    inventory({ preset }: AnalyticsQueryDto): Promise<InventoryAnalytics>;
    customers({ preset }: AnalyticsQueryDto): Promise<CustomersAnalytics>;
    ai({ preset }: AnalyticsQueryDto): Promise<ChatbotAnalytics>;
    ops({ preset }: AnalyticsQueryDto): Promise<OpsAnalytics>;
    money({ preset }: AnalyticsQueryDto): Promise<MoneyAnalytics>;
    stockExtra({ preset }: AnalyticsQueryDto, req: RequestWithUser): Promise<StockExtraAnalytics>;
    tokens({ preset }: AnalyticsQueryDto): Promise<TokenAnalytics>;
    getHeldCutoff(): Promise<HeldCutoff>;
    saveHeldCutoff(req: RequestWithUser, body: HeldCutoffDto): Promise<HeldCutoff>;
}
//# sourceMappingURL=analytics.controller.d.ts.map