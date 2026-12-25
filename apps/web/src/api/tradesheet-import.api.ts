import { useApiClient } from '@/api/api-client';
import {
    TradesheetImportPlanSchema,
    TradesheetImportResultSchema,
    TradesheetLotDetailSchema,
    TradesheetLotsListSchema,
    TradesheetPLinesSchema,
    TradesheetSalesListSchema,
    type TradesheetLotsQuery,
    type TradesheetSalesQuery,
    type TradesheetImportRequest,
} from '@goldilocks/shared-types';

/** Monthly trade-sheet import (roadmap 1.19). Admin only on the server. */
export function useTradesheetImportApi() {
    const client = useApiClient();
    return {
        preview: (body: TradesheetImportRequest) => client.post('/tradesheet-import/preview', body, TradesheetImportPlanSchema),
        commit: (body: TradesheetImportRequest) => client.post('/tradesheet-import/commit', body, TradesheetImportResultSchema),
        sales: (body: TradesheetSalesQuery) => client.post('/tradesheet-import/sales', body, TradesheetSalesListSchema),
        plines: (saleId: number) => client.get(`/tradesheet-import/sales/${saleId}/plines`, TradesheetPLinesSchema),
        lots: (body: TradesheetLotsQuery) => client.post('/tradesheet-import/lots', body, TradesheetLotsListSchema),
        lot: (id: number) => client.get(`/tradesheet-import/lots/${id}`, TradesheetLotDetailSchema),
    };
}
