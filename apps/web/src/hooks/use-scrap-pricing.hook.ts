import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useTradeApi } from '@/api/trade.api';
import { queryKeys } from '@/lib/query-keys';
import { isWeighed, scrapMetal, type PricedScrap, type ScrapLine } from '@/lib/scrap';
import type { MeltCalculatorRequest, MetalType } from '@goldilocks/shared-types';

const DEBOUNCE_MS = 150;

/**
 * Prices the quote's scrap lines, one melt call each, at the quote's own spot for the metal. A line is priced only by
 * the answer to what is on screen now: an older figure, or one whose last fetch failed, is never handed out.
 */
export function useScrapPricing(lines: ScrapLine[], spots: Record<MetalType, number | null>) {
    const api = useTradeApi();
    const filled = lines.filter(isWeighed);
    const wanted = JSON.stringify(
        filled.map((line): MeltCalculatorRequest | null => {
            const spot = spots[scrapMetal(line.category)];
            return spot && spot > 0 ? { category: line.category, weight: line.weight, customSpot: spot } : null;
        }),
    );
    const [asked, setAsked] = useState(wanted);
    useEffect(() => {
        const handle = setTimeout(() => setAsked(wanted), DEBOUNCE_MS);
        return () => clearTimeout(handle);
    }, [wanted]);
    const payloads = JSON.parse(asked) as (MeltCalculatorRequest | null)[];

    const queries = useQueries({
        queries: payloads.map((payload, index) => ({
            // The index keeps two empty payloads from sharing one key.
            queryKey: payload ? queryKeys.trade.melt(payload) : ([...queryKeys.trade.melt(null), 'scrap', index] as const),
            queryFn: () => api.calculateMelt(payload as MeltCalculatorRequest),
            enabled: payload !== null,
        })),
    });

    const current = asked === wanted;
    const priced = filled.flatMap((line, index): PricedScrap[] => {
        const query = queries[index];
        const data = current && payloads[index] && query && !query.isError ? query.data : undefined;
        return data ? [{ ...line, metal: data.metal, spot: data.spot, value: data.meltValue }] : [];
    });
    const error = current ? ((queries.find((query) => query.isError)?.error ?? null) as Error | null) : null;

    // The same object until a figure changes: the quote's cart is built from it, and a new cart reprices the preview.
    const filledKey = JSON.stringify(filled);
    const pricedKey = JSON.stringify(priced);
    return useMemo(() => {
        const held = JSON.parse(filledKey) as ScrapLine[];
        const done = JSON.parse(pricedKey) as PricedScrap[];
        return {
            filled: held,
            priced: done,
            error,
            /** True while a filled line is still waiting for its price; a failed one is an error instead. */
            pending: !error && done.length !== held.length,
        };
    }, [filledKey, pricedKey, error]);
}
