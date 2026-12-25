import { request } from '@/api/http-client';

// Only api/metal-spot-prices.api.ts and code not yet moved to '@/api/http-client' import from here.
export { ApiError } from '@/api/http-client';

export function useApi() {
    return { request };
}
