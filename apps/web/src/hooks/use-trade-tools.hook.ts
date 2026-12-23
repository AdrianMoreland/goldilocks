import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTradeApi } from '@/api/trade.api';
import { queryKeys } from '@/lib/query-keys';
import type { MetalType } from '@/lib/types';
import { usePricingSettings } from '@/app/dashboard/context/pricing-settings-context';
import { useToolSpot } from '@/app/dashboard/context/tool-spots-context';
import { usePricingTools, useTradeStore, type CartItemState } from '@/app/dashboard/context/pricing-tools-context';
import { defaultPercentFor, repriceItems } from '@/lib/trade-percent';
import { useMeltCalculator } from './use-melt-calculator.hook';
import { findDefaultProduct } from '@/lib/default-product';
import { feeCart } from '@/lib/card-fee';
import {
    MeltCategoryKeyEnum,
    type TradeCartRequest,
    type TradeTransactionType,
} from '@goldilocks/shared-types';

const DEBOUNCE_MS = 150;

export const MELT_CATEGORY_OPTIONS = MeltCategoryKeyEnum.options;

/**
 * Trade tab state + calculations - buy/sell cart and melt/scrap calculator,
 * scoped to a single metal mode. Ported from the Merrion Gold Apps Script
 * tool's Scripts.Trade.html + Api.Trade.gs/Api.Melt.gs.
 *
 * The spot here is this tool's own: it follows the metal's card until edited,
 * then it is held here and the card, the table and the other tools are left
 * alone (see tool-spots-context). Reset re-attaches it to the card.
 */
export function useTradeTools(
    metal: MetalType,
    selectedProductIds: number[] = [],
    pendingTradeProductId: number | null = null,
    clearPendingTradeProduct: () => void = () => {},
) {
    const api = useTradeApi();
    const { getAdjustmentDelta } = usePricingSettings();
    const { spot, detached: spotDetached, setSpot, reset: resetSpot } = useToolSpot('trade', metal);
    const {
        transactionType,
        setTransactionType: setTransactionTypeState,
        tradeListRef,
        pendingTradeList,
        clearPendingTradeList,
        cardFee,
    } = usePricingTools();

    // Cart + spot are kept per metal, not reset on every switch - leaving
    // metal X's quote and looking at metal Y (or its dashboard card) must
    // not discard what was being built for X, so the panel can work like a
    // running quote per metal instead of a single throwaway scratchpad.
    // They are held by the provider, so they also outlive this component.
    const { cartsByMetal, setCartsByMetal, memory } = useTradeStore();

    const items = cartsByMetal[metal] ?? [];

    // A ref rather than state: syncing the product-table selection can add
    // several items in one pass (see the effect below), which needs several
    // fresh ids synchronously - state's next-render-only update can't do that.
    const newItemId = useCallback(() => memory.current.nextItemId++, [memory]);

    const setItemsForMetal = useCallback(
        (updater: (current: CartItemState[]) => CartItemState[]) => {
            setCartsByMetal((prev) => ({ ...prev, [metal]: updater(prev[metal] ?? []) }));
        },
        [metal, setCartsByMetal],
    );

    const [subTab, setSubTab] = useState<'products' | 'melt'>('products');
    const melt = useMeltCalculator(subTab === 'melt');

    const bootstrapQuery = useQuery({
        queryKey: queryKeys.trade.bootstrap(metal),
        queryFn: () => api.getBootstrap(metal),
        refetchInterval: 60_000,
    });

    const products = useMemo(() => bootstrapQuery.data?.products ?? [], [bootstrapQuery.data]);

    // Active Weekend/Volatile/Metal-Shortage modes (see Settings tab), as a
    // percentage-point delta for whichever side of the trade is in play.
    const adjustmentDeltaPct = useMemo(
        () => getAdjustmentDelta(metal, transactionType === 'buying' ? 'sell' : 'buy') * 100,
        [getAdjustmentDelta, metal, transactionType],
    );

    // Seed a metal's quote the FIRST time it's ever visited in this session
    // only - switching away and back later leaves whatever's there alone.
    useEffect(() => {
        if (!bootstrapQuery.data || memory.current.seeded.has(metal)) return;
        memory.current.seeded.add(metal);

        const defaultProduct = findDefaultProduct(metal, bootstrapQuery.data!.products);
        setCartsByMetal((prev) => ({
            ...prev,
            [metal]: defaultProduct
                ? [
                      {
                          id: newItemId(),
                          productId: defaultProduct.id,
                          quantity: 1,
                          percent: defaultPercentFor(bootstrapQuery.data!.products, defaultProduct.id, transactionType, adjustmentDeltaPct),
                      },
                  ]
                : [],
        }));
        // transactionType/adjustmentDeltaPct intentionally omitted: this must
        // only run once per metal (its first load), not on every toggle.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [metal, bootstrapQuery.data]);

    // "Open in Trade" from the Product tab: replace this metal's cart with
    // just the product that was opened, as soon as its data is available.
    useEffect(() => {
        if (pendingTradeProductId == null) return;
        const product = products.find((p) => p.id === pendingTradeProductId);
        if (!product) return;

        setItemsForMetal(() => [
            {
                id: newItemId(),
                productId: product.id,
                quantity: 1,
                percent: defaultPercentFor(products, product.id, transactionType, adjustmentDeltaPct),
            },
        ]);
        clearPendingTradeProduct();
        // transactionType/adjustmentDeltaPct read at trigger time only - this
        // must fire once per pending id, not every time either one changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingTradeProductId, products, clearPendingTradeProduct, setItemsForMetal, newItemId]);

    // Mirror the product table's row-selection checkboxes into this metal's
    // cart: whatever's checked there (and belongs to this metal - the table
    // selection isn't cleared when its own tab switches) is what shows up
    // here, priced with its own premium/discount. Existing quantity/percent
    // edits are preserved for products that stay selected; an empty
    // selection is left alone (unchecking every row shouldn't wipe out a
    // cart being built by hand).
    const relevantSelectedIds = useMemo(
        () => selectedProductIds.filter((id) => products.some((p) => p.id === id)),
        [selectedProductIds, products],
    );

    // An item keeps the table row it came from (baseId) even when its variant is switched in the Trade tab, so the
    // sync below still recognises it and does not reset it.
    useEffect(() => {
        if (!relevantSelectedIds.length) {
            delete memory.current.synced[metal];
            return;
        }
        // Unchanged since it was last copied: this is a remount, and rebuilding would drop lines added by hand.
        const selection = `${relevantSelectedIds}|${transactionType}|${adjustmentDeltaPct}`;
        if (memory.current.synced[metal] === selection) return;
        memory.current.synced[metal] = selection;

        setItemsForMetal((current) => {
            const existingByBaseId = new Map(current.map((item) => [item.baseId ?? item.productId, item]));
            return relevantSelectedIds.map((productId) => {
                const existing = existingByBaseId.get(productId);
                if (existing) return existing;
                return {
                    id: newItemId(),
                    productId,
                    quantity: 1,
                    percent: defaultPercentFor(products, productId, transactionType, adjustmentDeltaPct),
                };
            });
        });
    }, [relevantSelectedIds, products, transactionType, adjustmentDeltaPct, newItemId, setItemsForMetal, metal, memory]);

    // Price/Buyback lives in the pricing-tools context so a keyboard shortcut
    // can flip it from anywhere - so re-default the cart's premium/discount
    // whenever it changes, not just when this tab's own toggle is clicked. A
    // market mode switched on or off moves the lines still on the default.
    // Remembered per metal: a list you come back to is never left on the other side's percentages.
    useEffect(() => {
        if (!products.length) return;
        const basis = { side: transactionType, delta: adjustmentDeltaPct };
        const previous = memory.current.pricedOn[metal];
        memory.current.pricedOn[metal] = basis;
        if (previous) setItemsForMetal((current) => repriceItems(current, products, previous, basis));
    }, [metal, transactionType, products, adjustmentDeltaPct, setItemsForMetal, memory]);

    useEffect(() => {
        if (transactionType === 'buying') setSubTab('products'); // melt only makes sense when selling
    }, [transactionType]);

    // "Open in Trade tool" from the notebook: its list replaces this metal's, at its own percentages and spot.
    // Declared after the re-default above, so the list's percentages win. The spot is this tool's own, never the card's.
    useEffect(() => {
        const list = pendingTradeList;
        if (!list || list.metal !== metal || list.side !== transactionType || !products.length) return;

        const known = list.items.filter((item) => products.some((p) => p.id === item.productId));
        if (known.length) {
            setItemsForMetal(() =>
                known.map(({ productId, quantity, percent }) => ({ id: newItemId(), productId, quantity, percent })),
            );
            setSpot(list.spot);
            setSubTab('products');
        }
        if (known.length < list.items.length) toast.error('Some products are no longer available and were left out');
        clearPendingTradeList();
    }, [pendingTradeList, metal, transactionType, products, newItemId, setItemsForMetal, setSpot, clearPendingTradeList]);

    const setTransactionType = setTransactionTypeState;

    const addItem = useCallback(() => {
        const lastProductId = items.length ? items[items.length - 1].productId : (products[0]?.id ?? null);
        if (lastProductId === null) return;

        setItemsForMetal((current) => [
            ...current,
            {
                id: newItemId(),
                productId: lastProductId,
                quantity: 1,
                percent: defaultPercentFor(products, lastProductId, transactionType, adjustmentDeltaPct),
            },
        ]);
    }, [items, products, newItemId, transactionType, adjustmentDeltaPct, setItemsForMetal]);

    const removeItem = useCallback((id: number) => {
        setItemsForMetal((current) => current.filter((item) => item.id !== id));
    }, [setItemsForMetal]);

    const updateItemProduct = useCallback(
        (id: number, productId: number) => {
            setItemsForMetal((current) =>
                current.map((item) =>
                    item.id === id
                        ? { ...item, productId, baseId: productId, percent: defaultPercentFor(products, productId, transactionType, adjustmentDeltaPct) }
                        : item,
                ),
            );
        },
        [products, transactionType, adjustmentDeltaPct, setItemsForMetal],
    );

    /** Switches a line to another variant of the same product (Regular, US, PAMP, CombiBar...) and uses that variant's own premium or discount. */
    const updateItemVariant = useCallback(
        (id: number, productId: number) => {
            setItemsForMetal((current) =>
                current.map((item) =>
                    item.id === id
                        ? { ...item, productId, baseId: item.baseId ?? item.productId, percent: defaultPercentFor(products, productId, transactionType, adjustmentDeltaPct) }
                        : item,
                ),
            );
        },
        [products, transactionType, adjustmentDeltaPct, setItemsForMetal],
    );

    const updateItemQuantity = useCallback((id: number, quantity: number) => {
        setItemsForMetal((current) =>
            current.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, Math.floor(quantity) || 1) } : item)),
        );
    }, [setItemsForMetal]);

    const updateItemPercent = useCallback((id: number, percent: number) => {
        setItemsForMetal((current) => current.map((item) => (item.id === id ? { ...item, percent } : item)));
    }, [setItemsForMetal]);

    /**
     * Prices the same items from the other side of the trade (Buyback when
     * quoting Price, and vice versa) at each product's own default
     * premium/discount plus any active market mode - for customer messages
     * that show both figures. The cart on screen is left untouched.
     */
    const quoteOppositeSide = useCallback(
        (customSpot: number) => {
            const other: TradeTransactionType = transactionType === 'buying' ? 'selling' : 'buying';
            const delta = getAdjustmentDelta(metal, other === 'buying' ? 'sell' : 'buy') * 100;

            const priced = api.calculateCart({
                metalType: metal,
                transactionType: other,
                customSpot,
                items: items
                    .filter((i) => i.productId !== null)
                    .map((i) => ({
                        productId: i.productId as number,
                        quantity: i.quantity,
                        percent: defaultPercentFor(products, i.productId, other, delta),
                    })),
            });
            return cardFee ? priced.then(feeCart) : priced;
        },
        [api, transactionType, getAdjustmentDelta, metal, items, products, cardFee],
    );

    const itemsView = useMemo(
        () =>
            items.map((item) => ({
                ...item,
                product: products.find((p) => p.id === item.productId) ?? null,
            })),
        [items, products],
    );

    useEffect(() => {
        const lines = itemsView.flatMap(({ product, quantity, percent }) =>
            product ? [{ productId: product.id, productName: product.name, quantity, percent }] : [],
        );
        const fee = cardFee && transactionType === 'buying' ? { cardFee: true } : {};
        tradeListRef.current =
            spot && spot > 0 && lines.length ? { metal, side: transactionType, spot, items: lines, ...fee } : null;
        return () => {
            tradeListRef.current = null;
        };
    }, [itemsView, metal, transactionType, spot, tradeListRef, cardFee]);

    // ── Cart pricing (debounced) ────────────────────────────────────────────
    const [cartPayload, setCartPayload] = useState<TradeCartRequest | null>(null);

    useEffect(() => {
        if (!spot || spot <= 0 || !items.length || items.some((i) => i.productId === null)) {
            setCartPayload(null);
            return;
        }

        const handle = setTimeout(() => {
            setCartPayload({
                metalType: metal,
                transactionType,
                customSpot: spot,
                items: items.map((i) => ({
                    productId: i.productId as number,
                    quantity: i.quantity,
                    percent: i.percent,
                })),
            });
        }, DEBOUNCE_MS);

        return () => clearTimeout(handle);
    }, [metal, transactionType, spot, items]);

    const cartQuery = useQuery({
        queryKey: queryKeys.trade.cart(cartPayload),
        queryFn: () => api.calculateCart(cartPayload as TradeCartRequest),
        enabled: cartPayload !== null,
        placeholderData: (prev) => prev,
    });

    // The Results, every copy, the messages and the trade sheet rows all read this.
    const cartResult = useMemo(
        () => (cardFee && cartQuery.data ? feeCart(cartQuery.data) : cartQuery.data),
        [cartQuery.data, cardFee],
    );

    return {
        bootstrap: bootstrapQuery.data,
        bootstrapLoading: bootstrapQuery.isLoading,
        bootstrapError: bootstrapQuery.error,
        products,

        transactionType,
        setTransactionType,

        spot,
        spotDetached,
        setSpot,
        resetSpot,
        minSpot: bootstrapQuery.data?.minSpot ?? 0,
        maxSpot: bootstrapQuery.data?.maxSpot ?? 0,

        items: itemsView,
        addItem,
        removeItem,
        updateItemProduct,
        updateItemVariant,
        updateItemQuantity,
        updateItemPercent,

        subTab,
        setSubTab,

        quoteOppositeSide,

        cartResult,
        cartLoading: cartQuery.isFetching,
        cartError: cartQuery.error as Error | null,

        ...melt,
    };
}
