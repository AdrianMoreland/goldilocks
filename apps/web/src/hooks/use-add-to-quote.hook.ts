import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTradeApi } from '@/api/trade.api';
import { queryKeys } from '@/lib/query-keys';
import { features } from '@/config/features';
import type { MetalType } from '@/lib/types';
import { usePricingSettings } from '@/app/dashboard/context/pricing-settings-context';
import { usePricingTools, useTradeStore } from '@/app/dashboard/context/pricing-tools-context';
import { defaultPercentFor } from '@/lib/trade-percent';
import { addToList, lineToAddTo, takeOneFromList, withMetalName } from '@/lib/trade-list';

export interface QuoteProduct {
    id: number;
    metalType: MetalType;
    name: string;
}

/**
 * Adds one of a product to the Trade tool's list, at the product's own premium or discount plus any market mode, and
 * offers an Undo. The returned function never changes, so a table that holds it does not re-render with the list.
 */
export function useAddToQuote() {
    const tradeApi = useTradeApi();
    const queryClient = useQueryClient();
    const { getAdjustmentDelta } = usePricingSettings();
    const { transactionType, setActiveTab, openTools } = usePricingTools();
    const { setItems, memory, items } = useTradeStore();

    // Read when the button is pressed, and again once the products are in.
    const latest = useRef({ tradeApi, getAdjustmentDelta, transactionType, setActiveTab, openTools, items });
    useEffect(() => {
        latest.current = { tradeApi, getAdjustmentDelta, transactionType, setActiveTab, openTools, items };
    });

    return useCallback(
        async ({ id, metalType, name }: QuoteProduct) => {
            const data = await queryClient
                .ensureQueryData({
                    queryKey: queryKeys.trade.bootstrap(metalType),
                    queryFn: () => latest.current.tradeApi.getBootstrap(metalType),
                })
                .catch(() => null);
            const called = withMetalName(name, metalType);
            if (!data?.products.some((p) => p.id === id)) {
                toast.error(`Couldn't add ${called} to the quote. Press refresh and try again.`);
                return;
            }
            const now = latest.current;
            const side = now.transactionType;
            const delta = now.getAdjustmentDelta(metalType, side === 'buying' ? 'sell' : 'buy') * 100;
            const line = {
                id: memory.current.nextItemId++,
                metal: metalType,
                productId: id,
                quantity: 1,
                percent: defaultPercentFor(data.products, id, side, delta),
            };
            const another = now.items.some((item) => item.productId === id);
            // The line this press changes, for the Undo: its product can be switched before that is pressed.
            let changed = line.id;
            setItems((current) => {
                changed = lineToAddTo(current, line);
                return addToList(current, line);
            });

            // On a phone the tools are a sheet over the table, so it stays shut: the bar at the bottom offers it.
            const phone = features.redesign && window.matchMedia('(max-width: 900px)').matches;
            if (!phone) {
                now.setActiveTab('trade');
                now.openTools();
            }
            toast.success(another ? `Added another ${called}` : `Added ${called} to the quote`, {
                // At the top on a phone, clear of the quote bar.
                // Its Undo is a thumb-sized target there too.
                ...(phone && { position: 'top-center' as const, actionButtonStyle: { minHeight: 44, minWidth: 44 } }),
                action: { label: 'Undo', onClick: () => setItems((current) => takeOneFromList(current, changed)) },
            });
        },
        [queryClient, setItems, memory],
    );
}
