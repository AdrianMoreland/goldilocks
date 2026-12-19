import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { MetalTypeEnum } from '@goldilocks/shared-types';
import { MarketDataService } from '../../market-data/market-data.service';
import type { AiTool, AiToolContext } from './ai-tool.port';
import { matchProducts } from './product-matcher';
import { describeSpot } from './spot-description';

const schema = z.object({
    query: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe(
            'Which product, in the customer\'s words, e.g. "100g gold bar", "1oz Krugerrand", "silver coins".',
        ),
    metal: MetalTypeEnum.optional().describe(
        'The metal, if the customer named one and the query does not.',
    ),
    quantity: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .default(1)
        .describe(
            'How many the customer wants. Totals are worked out for you.',
        ),
});

/**
 * Prices of catalogue products, exactly as the dashboard's product table shows
 * them. The model is given finished figures (per unit and, for a quantity,
 * totals) and must quote them as they are.
 */
@Injectable()
export class FindProductPricesTool implements AiTool<z.infer<typeof schema>> {
    readonly name = 'findProductPrices';
    readonly description =
        'Looks up what products cost right now: "price" is what the customer pays us (VAT included), "buyback" is what we pay the customer. Figures are those shown in the dashboard product table, from the current spot. Always use this for any price; never work out or remember a price yourself. Returns every matching product, so a vague request returns several.';
    readonly schema = schema;

    constructor(private readonly marketData: MarketDataService) {}

    async run(
        args: z.infer<typeof schema>,
        context: AiToolContext,
    ): Promise<unknown> {
        const { products, spots } = await this.marketData.getPricedCatalogue(
            context.spotOverrides,
        );
        const {
            products: matches,
            ambiguous,
            needsMetal,
        } = matchProducts(products, args.query, args.metal);

        if (matches.length === 0) {
            return {
                matchCount: 0,
                note: 'No product matches that. Do not guess a price: tell the staff member, and ask what product or weight the customer means.',
            };
        }

        const metals = [...new Set(matches.map((p) => p.metalType))];
        return {
            matchCount: matches.length,
            ...(needsMetal
                ? {
                      note: 'The request named no metal and these products come in more than one. Ask the staff member which metal the customer means before quoting; whenever you list a product, say its metal.',
                  }
                : ambiguous
                  ? {
                        note: 'Several products fit. List the relevant ones with their prices, or ask which the customer means. Always name the metal of each product.',
                    }
                  : {}),
            quantity: args.quantity,
            spot: spots
                .filter((s) => metals.includes(s.metalType))
                .map((s) => describeSpot(s, context.now)),
            products: matches.map((p) => {
                // A side whose spread is 0 was never priced: say so, never quote bare spot.
                const sellPriced = p.spreadSell !== 0;
                const buyPriced = p.spreadBuy !== 0;
                return {
                    name: p.name,
                    metal: p.metalType,
                    // Name and metal together, so a listed product always says its metal.
                    label: `${p.metalType.toLowerCase()} ${p.name}`,
                    weightGrams: p.weight,
                    price: sellPriced ? p.priceSell : null,
                    priceExVat: sellPriced ? p.priceSellVatExcl : null,
                    vatRatePercent: Math.round(p.vatRate * 10_000) / 100,
                    buyback: buyPriced ? p.priceBuy : null,
                    ...(sellPriced && buyPriced
                        ? {}
                        : {
                              note: `${sellPriced ? 'Buyback' : 'Selling price'} is not priced for this product. Tell the staff member it is not set; do not quote or estimate it.`,
                          }),
                    // Global stock across all branches, not a branch's own.
                    inStock: p.stock > 0,
                    ...(args.quantity > 1
                        ? {
                              totalPrice: sellPriced
                                  ? p.priceSell * args.quantity
                                  : null,
                              totalBuyback: buyPriced
                                  ? p.priceBuy * args.quantity
                                  : null,
                          }
                        : {}),
                };
            }),
        };
    }
}
