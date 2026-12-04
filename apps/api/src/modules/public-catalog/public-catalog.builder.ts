import { Injectable } from '@nestjs/common';
import {
    MetalType,
    PublicCatalog,
    downsampleSeries,
    publicAvailability,
    publicBranches,
    publicCatalogSchema,
    publicCategory,
    publicMint,
    publicSlug,
    spotFreshness,
} from '@goldilocks/shared-types';
import { LiveStockService } from '../live-stock/live-stock.service';
import { IntradaySpotService } from '../market-data/intraday-spot.service';
import { MarketDataService } from '../market-data/market-data.service';

const METAL_ORDER: MetalType[] = ['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM'];

function round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
    return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Turns the dashboard's priced products into the public shape. Prices are the dashboard's own
 * (MarketDataService prices them with calculateProductPrice); this only chooses what may leave the building.
 */
@Injectable()
export class PublicCatalogBuilder {
    constructor(
        private readonly marketData: MarketDataService,
        private readonly liveStock: LiveStockService,
        private readonly intraday: IntradaySpotService,
    ) {}

    async build(now: Date = new Date()): Promise<PublicCatalog> {
        const [quote, levels, history] = await Promise.all([
            this.marketData.getPublicQuote(),
            this.liveStock.productLevels(),
            this.intraday.lastDay(now),
        ]);
        const levelOf = new Map(levels.map((l) => [l.productId, l]));

        const freshness = spotFreshness({
            snapshotAt: quote.snapshotAt,
            lastFetchAt: quote.lastFetchAt,
            now,
        });
        const stale =
            quote.degradedMetals.length > 0 ||
            quote.hasFallback ||
            freshness.state === 'stale' ||
            freshness.state === 'unknown';

        // What we pay per gram of each metal comes from the pricing engine's own Buyback (priceBuy), taken from the
        // heaviest active product of that metal so whole-euro rounding is smallest per gram. No margin is read here.
        const buybackPerGram = new Map<MetalType, number>();
        const heaviest = new Map<MetalType, number>();
        for (const p of quote.products) {
            if (!p.isActive || p.weight <= 0 || p.priceBuy <= 0) continue;
            if (p.weight > (heaviest.get(p.metalType) ?? 0)) {
                heaviest.set(p.metalType, p.weight);
                buybackPerGram.set(p.metalType, round4(p.priceBuy / p.weight));
            }
        }

        const spot = METAL_ORDER.flatMap((metal) => {
            const s = quote.spots.find((x) => x.metalType === metal);
            return s
                ? [
                      {
                          metal,
                          eurPerOz: round2(s.priceEur),
                          changePct: s.changePercent,
                          buybackPerGram: buybackPerGram.get(metal) ?? null,
                          history24h: stale
                              ? []
                              : downsampleSeries(history.get(metal) ?? []),
                      },
                  ]
                : [];
        });

        const products = quote.products
            .filter((p) => p.isActive)
            .map((p) => {
                // While stale the last known price still goes out, flagged by `stale`: the shop shows it as the last
                // price rather than none, and a colleague confirms the final price on every order request.
                const sellPrice = p.priceSell;
                // Branch stock from the live stock board where the product is matched to its lines; otherwise the
                // product's own stock figure decides in stock or supplier order, with no branch named.
                const level = levelOf.get(p.id);
                const branches = publicBranches(level?.branches);
                const availability = level
                    ? branches.length > 0
                        ? 'in-stock'
                        : 'supplier-order'
                    : publicAvailability(p.stock);
                return {
                    id: p.id,
                    slug: publicSlug(p.sku),
                    sku: p.sku,
                    name: p.name,
                    metal: p.metalType,
                    category: publicCategory(p.category, p.sku),
                    weightGrams: p.weight,
                    mint: publicMint(p.name),
                    availability,
                    branches,
                    lowStock: branches.length > 0 && level?.state === 'LOW',
                    sellPrice,
                    buybackPrice: p.priceBuy > 0 ? p.priceBuy : null,
                    pricePerGram:
                        sellPrice !== null && p.weight > 0
                            ? round2(sellPrice / p.weight)
                            : null,
                };
            });

        // The response is checked against the published contract, so a field can never leak by accident.
        return publicCatalogSchema.parse({
            asOf: quote.snapshotAt ?? now.toISOString(),
            stale,
            spot,
            products,
        });
    }
}
