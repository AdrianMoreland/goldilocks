import { useApiClient } from '@/api/api-client';
import {
    StaffOrderRequestListSchema,
    StaffOrderRequestSchema,
    type UpdateOrderRequest,
} from '@goldilocks/shared-types';

/** Website order requests, for staff holding page.order-requests. */
export function useOrderRequestsApi() {
    const client = useApiClient();
    return {
        list: () => client.get('/order-requests', StaffOrderRequestListSchema),
        update: (id: number, body: UpdateOrderRequest) => client.patch(`/order-requests/${id}`, body, StaffOrderRequestSchema),
    };
}
