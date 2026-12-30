import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTradeApi } from '@/api/trade.api';
import { queryKeys } from '@/lib/query-keys';
import type { MetalType } from '@/lib/types';
import { preview } from '@/config/features';
import { usePricingSettings } from '@/app/dashboard/context/pricing-settings-context';
import { useToolSpot } from '@/app/dashboard/context/tool-spots-context';
import { usePricingTools, useTradeStore, type CartItemState } from '@/app/dashboard/context/pricing-tools-context';
import { defaultPercentFor, repriceItems } from '@/lib/trade-percent';
import { useMeltCalculator } from './use-melt-calculator.hook';
import { findDefaultProduct } from '@/lib/default-product';
import { feeCart } from '@/lib/card-fee';
import { listTotal, mergeCarts, originRow, syncTicked, TRADE_METALS, withEmptyLine } from '@/lib/trade-list';
import type { TradeList } from '@/lib/notebook-channel';
import { isWeighed, scrapMetal, type QuoteCart, type ScrapLine } from '@/lib/scrap';
import { useScrapPricing } from './use-scrap-pricing.hook';
import {
    MeltCategoryKeyEnum,
    type MeltCategoryKey,
    type TradeCartRequest,
    type TradeCartResponse,
    type TradeTransactionType,
} from '@goldilocks/shared-types';

const DEBOUNCE_MS = 150;

export const MELT_CATEGORY_OPTIONS = MeltCategoryKeyEnum.options;

/**
 * Trade tab state + calculations - buy/sell list and melt/scrap calculator.
 * Ported from the Merrion Gold Apps Script tool's Scripts.Trade.html +
 * Api.Trade.gs/Api.Melt.gs.
 *
 * One list for all metals: each line keeps its metal, and `metal` (the card
 * that is selected) decides which metal new lines are for and which spot is on
 * screen. Each metal's spot is this tool's own: it follows the card until
 * edited, then it is held here and the card, the table and the other tools are
 * left alone (see tool-spots-context). Reset re-attaches it to the card.
 */
export function useTradeTools(
    metal: MetalType,
    selectedProductIds: number[] = [],
    pendingTradeProductId: number | null = null,
    clearPendingTradeProduct: () => void = () => {},
) {
    // Held, so that `quoteOppositeSide` changes only when what it prices from changes (the client is one constant).
    const tradeApi = useTradeApi();
    const [api] = useState(tradeApi);
    const { getAdjustmentDelta } = usePricingSettings();
    const gold = useToolSpot('trade', 'GOLD');
    const silver = useToolSpot('trade', 'SILVER');
    const platinum = useToolSpot('trade', 'PLATINUM');
    const palladium = useToolSpot('trade', 'PALLADIUM');
    const toolSpots = { GOLD: gold, SILVER: silver, PLATINUM: platinum, PALLADIUM: palladium };
    const { spot, detached: spotDetached, setSpot, reset: resetSpot } = toolSpots[metal];
    const {
        transactionType,
        setTransactionType: setTransactionTypeState,
        tradeListRef,
        pendingTradeList,
        clearPendingTradeList,
        cardFee,
    } = usePricingTools();

    // The list is held by the provider, so it outlives this component and a change of metal card.
    const { items, setItems, memory, scrap, setScrap } = useTradeStore();
    // v05: scrap lines count on a Buyback quote only. With the switch off or on Price they are kept, not used.
    const scrapLines = useMemo(
        () => (preview.v05 && transactionType === 'selling' ? (scrap ?? []) : []),
        [scrap, transactionType],
    );

    // A ref rather than state: syncing the product-table selection can add
    // several items in one pass (see the effect below), which needs several
    // fresh ids synchronously - state's next-render-only update can't do that.
    const newItemId = useCallback(() => memory.current.nextItemId++, [memory]);

    const [subTab, setSubTab] = useState<'products' | 'melt'>('products');
    const melt = useMeltCalculator(subTab === 'melt');

    // Every metal's products: the list can hold lines of any of them.
    const bootstraps = useQueries({
        queries: TRADE_METALS.map((m) => ({
            queryKey: queryKeys.trade.bootstrap(m),
            queryFn: () => api.getBootstrap(m),
            refetchInterval: 60_000,
        })),
    });
    const bootstrapQuery = bootstraps[TRADE_METALS.indexOf(metal)]!;
    const [goldData, silverData, platinumData, palladiumData] = bootstraps.map((query) => query.data);

    const productsByMetal = useMemo(
        () => ({
            GOLD: goldData?.products ?? [],
            SILVER: silverData?.products ?? [],
            PLATINUM: platinumData?.products ?? [],
            PALLADIUM: palladiumData?.products ?? [],
        }),
        [goldData, silverData, platinumData, palladiumData],
    );
    const products = useMemo(() => TRADE_METALS.flatMap((m) => productsByMetal[m]), [productsByMetal]);

    // Active Weekend/Volatile/Metal-Shortage modes (see Settings tab), as a
    // percentage-point delta for whichever side of the trade is in play.
    const deltaFor = useCallback(
        (m: MetalType, side: TradeTransactionType) => getAdjustmentDelta(m, side === 'buying' ? 'sell' : 'buy') * 100,
        [getAdjustmentDelta],
    );
    const percentFor = useCallback(
        (m: MetalType, productId: number | null) =>
            defaultPercentFor(productsByMetal[m], productId, transactionType, deltaFor(m, transactionType)),
        [productsByMetal, transactionType, deltaFor],
    );
    const lineFor = useCallback(
        (m: MetalType, productId: number): CartItemState => ({
            id: newItemId(),
            metal: m,
            productId,
            quantity: 1,
            percent: percentFor(m, productId),
        }),
        [newItemId, percentFor],
    );

    // A click on another metal card keeps the list and offers one unfilled line for that metal.
    // Declared before the effects below, which may fill or replace that metal's lines.
    useEffect(() => {
        const previous = memory.current.lastMetal;
        memory.current.lastMetal = metal;
        if (previous !== undefined && previous !== metal) setItems((current) => withEmptyLine(current, metal, newItemId));
    }, [metal, setItems, memory, newItemId]);

    // The list starts with the default product of the metal first looked at, once per session.
    // v09: it starts empty, so the quote holds only what was added.
    useEffect(() => {
        if (preview.v09 || !bootstrapQuery.data || memory.current.seeded) return;
        memory.current.seeded = true;

        const defaultProduct = findDefaultProduct(metal, bootstrapQuery.data.products);
        if (!defaultProduct) return;
        const line = lineFor(metal, defaultProduct.id);
        setItems((current) => (current.some((item) => item.productId !== null) ? current : [line]));
        // lineFor is read once, at first load: a later toggle must not add the product again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [metal, bootstrapQuery.data]);

    // "Open in Trade" from the Product tab: replace this metal's lines with
    // just the product that was opened, as soon as its data is available.
    useEffect(() => {
        if (pendingTradeProductId == null) return;
        const product = productsByMetal[metal].find((p) => p.id === pendingTradeProductId);
        if (!product) return;

        const line = lineFor(metal, product.id);
        setItems((current) => [...current.filter((item) => item.metal !== metal), line]);
        clearPendingTradeProduct();
        // lineFor is read at trigger time only - this must fire once per pending
        // id, not every time the side or a market mode changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingTradeProductId, productsByMetal, metal, clearPendingTradeProduct, setItems]);

    // Mirror the product table's row-selection checkboxes into the list:
    // whatever's checked there is what shows up here, priced with its own
    // premium/discount. Existing quantity/percent edits are preserved for
    // products that stay selected; a metal with nothing ticked is left alone
    // (unchecking every row shouldn't wipe out a list being built by hand), though its lines stop belonging to a row.
    // An item keeps the table row it came from (baseId) even when its variant is switched in the Trade tab, so the
    // sync still recognises it and does not reset it.
    // v09 takes the two apart: the rows' buttons fill the list and ticks are only for copying.
    useEffect(() => {
        if (preview.v09) return;
        for (const m of TRADE_METALS) {
            const ticked = selectedProductIds.filter((id) => productsByMetal[m].some((p) => p.id === id));
            if (!ticked.length) {
                delete memory.current.synced[m];
                // Not before the products have loaded: until then nothing looks ticked.
                if (productsByMetal[m].length) setItems((current) => syncTicked(current, m, ticked, (productId) => lineFor(m, productId)));
                continue;
            }
            // Unchanged since it was last copied: this is a remount, and rebuilding would drop lines added by hand.
            const selection = `${ticked}|${transactionType}|${deltaFor(m, transactionType)}`;
            if (memory.current.synced[m] === selection) continue;
            memory.current.synced[m] = selection;

            setItems((current) => syncTicked(current, m, ticked, (productId) => lineFor(m, productId)));
        }
    }, [selectedProductIds, productsByMetal, transactionType, deltaFor, lineFor, setItems, memory]);

    // Price/Buyback lives in the pricing-tools context so a keyboard shortcut
    // can flip it from anywhere - so re-default the list's premium/discount
    // whenever it changes, not just when this tab's own toggle is clicked. A
    // market mode switched on or off moves the lines still on the default.
    useEffect(() => {
        for (const m of TRADE_METALS) {
            if (!productsByMetal[m].length) continue;
            const basis = { side: transactionType, delta: deltaFor(m, transactionType) };
            const previous = memory.current.pricedOn[m];
            memory.current.pricedOn[m] = basis;
            if (!previous || (previous.side === basis.side && previous.delta === basis.delta)) continue;
            setItems((current) =>
                current.map((item) =>
                    item.metal === m ? repriceItems([item], productsByMetal[m], previous, basis)[0]! : item,
                ),
            );
        }
    }, [transactionType, productsByMetal, deltaFor, setItems, memory]);

    useEffect(() => {
        if (transactionType === 'buying') setSubTab('products'); // melt only makes sense when selling
    }, [transactionType]);

    // "Open in Trade tool" from the notebook: its list replaces this metal's lines, at its own percentages and spot.
    // Declared after the re-default above, so the list's percentages win. The spot is this tool's own, never the card's.
    useEffect(() => {
        const list = pendingTradeList;
        if (!list || list.metal !== metal || list.side !== transactionType || !productsByMetal[metal].length) return;

        const known = list.items.filter((item) => productsByMetal[metal].some((p) => p.id === item.productId));
        const takesScrap = preview.v05 && list.side === 'selling';
        const openedScrap = takesScrap ? (list.scrap ?? []).filter((line) => scrapMetal(line.category) === metal) : [];
        if (known.length || openedScrap.length) {
            const opened = known.map(({ productId, quantity, percent }) => ({ id: newItemId(), metal, productId, quantity, percent }));
            setItems((current) => [...current.filter((item) => item.metal !== metal && item.productId !== null), ...opened]);
            // This metal's scrap is part of what the list replaces.
            if (takesScrap) {
                const lines = openedScrap.map((line) => ({ ...line, id: newItemId() }));
                setScrap((current) => [...current.filter((line) => scrapMetal(line.category) !== metal), ...lines]);
            }
            // A list at the live spot follows the card again: a spot typed here earlier must not price it, and pinning
            // the live one would skip the old-price warning.
            if (list.liveSpot) resetSpot();
            else setSpot(list.spot);
            setSubTab('products');
        }
        if (known.length < list.items.length) toast.error('Some products are no longer available and were left out');
        clearPendingTradeList();
    }, [pendingTradeList, metal, transactionType, productsByMetal, newItemId, setItems, setScrap, setSpot, resetSpot, clearPendingTradeList]);

    const setTransactionType = setTransactionTypeState;

    /** Adds the selected card metal's default product, filling that metal's unfilled line if there is one. */
    const addItem = useCallback(() => {
        const product = findDefaultProduct(metal, productsByMetal[metal]);
        if (!product) return;
        const line = lineFor(metal, product.id);
        setItems((current) => {
            const waiting = current.find((item) => item.productId === null && item.metal === metal);
            return waiting
                ? current.map((item) => (item === waiting ? { ...line, id: waiting.id } : item))
                : [...current, line];
        });
    }, [metal, productsByMetal, lineFor, setItems]);

    /** Takes a line out, and gives back how to undo that: the same line in its old place, repriced if the side or a mode changed since. */
    const removeItem = useCallback((id: number) => {
        const at = items.findIndex((item) => item.id === id);
        const removed = items[at];
        const was = removed && memory.current.pricedOn[removed.metal];
        setItems((current) => current.filter((item) => item.id !== id));
        return () => {
            if (!removed) return;
            const now = memory.current.pricedOn[removed.metal];
            const line = was && now ? repriceItems([removed], productsByMetal[removed.metal], was, now)[0]! : removed;
            setItems((current) => (current.some((item) => item.id === id) ? current : [...current.slice(0, at), line, ...current.slice(at)]));
        };
    }, [items, productsByMetal, memory, setItems]);

    /** Changes a line's product (or variant) and takes that product's own premium or discount. */
    const updateItemProduct = useCallback(
        (id: number, productId: number) => {
            setItems((current) =>
                current.map((item) =>
                    item.id === id
                        ? { ...item, productId, baseId: originRow(item, selectedProductIds), percent: percentFor(item.metal, productId) }
                        : item,
                ),
            );
        },
        [selectedProductIds, percentFor, setItems],
    );

    const updateItemQuantity = useCallback((id: number, quantity: number) => {
        setItems((current) =>
            current.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, Math.floor(quantity) || 1) } : item)),
        );
    }, [setItems]);

    const updateItemPercent = useCallback((id: number, percent: number) => {
        setItems((current) => current.map((item) => (item.id === id ? { ...item, percent } : item)));
    }, [setItems]);

    const addScrap = useCallback(() => {
        const line: ScrapLine = { id: newItemId(), category: '24ct', weight: 0 };
        setScrap((current) => [...current, line]);
    }, [newItemId, setScrap]);
    const updateScrap = useCallback(
        (id: number, change: { category?: MeltCategoryKey; weight?: number }) =>
            setScrap((current) => current.map((line) => (line.id === id ? { ...line, ...change } : line))),
        [setScrap],
    );
    const removeScrap = useCallback(
        (id: number) => setScrap((current) => current.filter((line) => line.id !== id)),
        [setScrap],
    );

    const itemsView = useMemo(
        () =>
            items.map((item) => ({
                ...item,
                product: productsByMetal[item.metal].find((p) => p.id === item.productId) ?? null,
            })),
        [items, productsByMetal],
    );

    /** The metals that have at least one filled line. */
    const listMetals = useMemo(
        () => TRADE_METALS.filter((m) => items.some((item) => item.metal === m && item.productId !== null)),
        [items],
    );

    // One list per metal for the notebook window, which takes one metal at a time.
    const tradeLists = useMemo(() => {
        const spots = { GOLD: gold.spot, SILVER: silver.spot, PLATINUM: platinum.spot, PALLADIUM: palladium.spot };
        const fee = cardFee && transactionType === 'buying' ? { cardFee: true } : {};
        return TRADE_METALS.flatMap((m): TradeList[] => {
            const lines = itemsView.flatMap(({ metal: of, product, quantity, percent }) =>
                of === m && product ? [{ productId: product.id, productName: product.name, quantity, percent }] : [],
            );
            const at = spots[m];
            const melted = scrapLines
                .filter((line) => isWeighed(line) && scrapMetal(line.category) === m)
                .map(({ category, weight }) => ({ category, weight }));
            const extra = melted.length ? { scrap: melted } : {};
            return at && at > 0 && (lines.length || melted.length)
                ? [{ metal: m, side: transactionType, spot: at, items: lines, ...fee, ...extra }]
                : [];
        });
    }, [itemsView, scrapLines, transactionType, cardFee, gold.spot, silver.spot, platinum.spot, palladium.spot]);

    useEffect(() => {
        tradeListRef.current = tradeLists.find((list) => list.metal === metal) ?? null;
        return () => {
            tradeListRef.current = null;
        };
    }, [tradeLists, metal, tradeListRef]);

    // ── List pricing (debounced), one request per metal ─────────────────────
    const wanted = JSON.stringify(
        TRADE_METALS.map((m): TradeCartRequest | null => {
            const at = toolSpots[m].spot;
            const lines = items.filter((i) => i.metal === m && i.productId !== null);
            return at && at > 0 && lines.length
                ? {
                      metalType: m,
                      transactionType,
                      customSpot: at,
                      items: lines.map((i) => ({ productId: i.productId as number, quantity: i.quantity, percent: i.percent })),
                  }
                : null;
        }),
    );
    const [priced, setPriced] = useState(wanted);
    useEffect(() => {
        const handle = setTimeout(() => setPriced(wanted), DEBOUNCE_MS);
        return () => clearTimeout(handle);
    }, [wanted]);
    const payloads = useMemo(() => JSON.parse(priced) as (TradeCartRequest | null)[], [priced]);

    const cartQueries = useQueries({
        queries: payloads.map((payload, index) => ({
            // The metal keeps the four empty payloads from sharing one key.
            queryKey: payload ? queryKeys.trade.cart(payload) : ([...queryKeys.trade.cart(null), TRADE_METALS[index]] as const),
            queryFn: () => api.calculateCart(payload as TradeCartRequest),
            enabled: payload !== null,
            placeholderData: (prev: TradeCartResponse | undefined) => prev,
        })),
    });

    // The Results, every copy, the messages and the trade sheet rows all read these.
    // A query with nothing to ask still holds its last answer, so that one is not used.
    const [goldCart, silverCart, platinumCart, palladiumCart] = cartQueries.map((query, index) => (payloads[index] ? query.data : undefined));
    const cartsByMetal = useMemo(() => {
        const carts: Partial<Record<MetalType, TradeCartResponse>> = {
            GOLD: goldCart,
            SILVER: silverCart,
            PLATINUM: platinumCart,
            PALLADIUM: palladiumCart,
        };
        for (const m of TRADE_METALS) {
            const data = carts[m];
            if (data && cardFee) carts[m] = feeCart(data);
        }
        return carts;
    }, [goldCart, silverCart, platinumCart, palladiumCart, cardFee]);
    const cartResult = useMemo(() => mergeCarts(items, cartsByMetal), [items, cartsByMetal]);

    /** True until every metal in the list is priced from what is on screen: nothing may be copied before. */
    const cartPending =
        priced !== wanted ||
        listMetals.some((m) => {
            const index = TRADE_METALS.indexOf(m);
            const query = cartQueries[index]!;
            return !payloads[index] || !query.data || query.isPlaceholderData;
        });

    // ── Scrap lines (v05): the melt call prices each, and the quote's cart carries them ────
    const scrapPricing = useScrapPricing(scrapLines, {
        GOLD: gold.spot,
        SILVER: silver.spot,
        PLATINUM: platinum.spot,
        PALLADIUM: palladium.spot,
    });
    const quoteCart = useMemo((): QuoteCart | undefined => {
        const { filled, priced } = scrapPricing;
        if (!filled.length) return cartResult;
        // Never a cart that is short of a line: nothing is shown or copied until every one is priced.
        if (priced.length !== filled.length) return undefined;
        const hasProducts = listMetals.length > 0;
        if (hasProducts && listTotal(items, cartResult) === undefined) return undefined;
        const spots = TRADE_METALS.flatMap((metalType) => {
            const spot =
                cartResult?.spots.find((s) => s.metalType === metalType)?.spot ??
                priced.find((line) => line.metal === metalType)?.spot;
            return spot === undefined ? [] : [{ metalType, spot }];
        });
        const base =
            hasProducts && cartResult
                ? cartResult
                : {
                      metalType: spots[0]!.metalType,
                      transactionType,
                      spot: spots[0]!.spot,
                      lines: [],
                      totalWeight: 0,
                      averagePerGram: 0,
                      totalPrice: 0,
                  };
        return { ...base, spots, scrap: priced };
    }, [scrapPricing, cartResult, listMetals, items, transactionType]);

    /**
     * Prices the same items from the other side of the trade (Buyback when
     * quoting Price, and vice versa) at each product's own default
     * premium/discount plus any active market mode - for customer messages
     * that show both figures. The list on screen is left untouched.
     */
    const quoteOppositeSide = useCallback(async () => {
        const other: TradeTransactionType = transactionType === 'buying' ? 'selling' : 'buying';
        const carts: Partial<Record<MetalType, TradeCartResponse>> = {};
        await Promise.all(
            payloads.map(async (payload) => {
                if (!payload) return;
                const m = payload.metalType;
                const cart = await api.calculateCart({
                    ...payload,
                    transactionType: other,
                    items: payload.items.map((i) => ({
                        ...i,
                        percent: defaultPercentFor(productsByMetal[m], i.productId, other, deltaFor(m, other)),
                    })),
                });
                carts[m] = cardFee ? feeCart(cart) : cart;
            }),
        );
        const merged = mergeCarts(items, carts);
        // A quote of scrap alone has no other side: we do not sell scrap.
        if (!merged && scrapLines.some(isWeighed)) {
            return { metalType: metal, transactionType: other, spot: 0, spots: [], lines: [], totalWeight: 0, averagePerGram: 0, totalPrice: 0 };
        }
        if (!merged) throw new Error('Nothing to price');
        return merged;
    }, [api, transactionType, payloads, items, productsByMetal, deltaFor, cardFee, scrapLines, metal]);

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
        listMetals,
        tradeLists,
        productsByMetal,
        /** Each metal's Trade tool spot, and which of them the user has typed. */
        spots: { GOLD: gold.spot, SILVER: silver.spot, PLATINUM: platinum.spot, PALLADIUM: palladium.spot },
        detachedSpots: TRADE_METALS.filter((m) => toolSpots[m].detached),
        addItem,
        removeItem,
        updateItemProduct,
        updateItemQuantity,
        updateItemPercent,

        subTab,
        setSubTab,

        quoteOppositeSide,

        cartResult,
        /** The scrap lines in use (v05, Buyback), and how their prices stand. */
        scrapLines,
        scrap: scrapPricing,
        quoteCart,
        addScrap,
        updateScrap,
        removeScrap,
        /** Scrap lines held but not counted: the quote is on Price. */
        heldScrap: preview.v05 && transactionType === 'buying' ? (scrap ?? []).length : 0,
        cartsByMetal,
        cartPending,
        cartLoading: cartQueries.some((query) => query.isFetching),
        cartError: (cartQueries.find((query) => query.error)?.error ?? null) as Error | null,

        ...melt,
    };
}
