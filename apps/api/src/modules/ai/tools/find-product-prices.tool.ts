import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { MetalTypeEnum } from '@goldilocks/shared-types';
import type { Product } from '@goldilocks/shared-types';
import {
    MarketDataService,
    type QuotedSpot,
} from '../../market-data/market-data.service';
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
            'Which product, in the customer\'s words, e.g. "100g gold bar", "1oz Krugerrand", "silver coins". Never add a metal they did not name.',
        ),
    metal: MetalTypeEnum.optional().describe(
        'The metal, only if the customer named one and the query does not. When they named none, leave this out, even if you expect it is gold: the result then tells you what to ask.',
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
        'Looks up what products cost right now: "price" is what the customer pays us (VAT included), "buyback" is what we pay the customer, "premiumPercent" is the premium over spot in that price (before VAT). Figures are those shown in the dashboard product table, from the current spot. Always use this for any price; never work out or remember a price yourself. Returns every matching product, so a vague request returns several. When the request names no metal and the product comes in more than one, it returns no prices except a conditional gold example, and you must ask which metal.';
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
            metals: candidateMetals,
        } = matchProducts(products, args.query, args.metal);

        if (matches.length === 0) {
            return {
                matchCount: 0,
                note: 'No product matches that. Do not guess a price: tell the staff member, and ask what product or weight the customer means.',
            };
        }

        if (needsMetal) {
            return this.clarifyMetal(
                products,
                matches,
                candidateMetals,
                args,
                spots,
                context,
            );
        }

        const metals = [...new Set(matches.map((p) => p.metalType))];
        return {
            matchCount: matches.length,
            ...(ambiguous
                ? {
                      note: 'Several products fit. List the relevant ones with their prices, or ask which the customer means. Always name the metal of each product.',
                  }
                : {}),
            quantity: args.quantity,
            spot: spotsOf(spots, metals, context),
            products: matches.map((p) => priced(p, args.quantity)),
        };
    }

    /**
     * The request named no metal and the product comes in more than one (D-33). The model must ask which
     * metal, so no metal's price is given except gold's, and gold's only as a labelled conditional example
     * ("If you mean the gold ..., the price is ..."). Gold is quoted only when exactly one live gold
     * product fits and its selling side is priced; otherwise there is no figure at all, only the question.
     * The other metals' prices and spots are left out, so the model cannot quote one and the figure check
     * flags any it writes.
     */
    private clarifyMetal(
        products: Product[],
        matches: Product[],
        candidateMetals: Product['metalType'][],
        args: z.infer<typeof schema>,
        spots: QuotedSpot[],
        context: AiToolContext,
    ): unknown {
        const golds = matchProducts(products, args.query, 'GOLD').products;
        const gold =
            golds.length === 1 && golds[0].spreadSell !== 0 ? golds[0] : null;
        const metalWords = candidateMetals.map((m) => m.toLowerCase());
        const ask = `The request named no metal and this product comes in ${metalWords.join(', ')}. Ask the staff member which metal the customer means; never choose a metal yourself.`;

        return {
            matchCount: matches.length,
            clarifyMetal: true,
            candidateMetals,
            // What fits, without a single price: these are for naming the choices, never for quoting.
            candidates: matches.map((p) => ({
                name: p.name,
                metal: p.metalType,
                label: `${p.metalType.toLowerCase()} ${p.name}`,
                weightGrams: p.weight,
            })),
            quantity: args.quantity,
            conditionalGold: gold
                ? { conditional: true, ...priced(gold, args.quantity) }
                : null,
            spot: gold ? spotsOf(spots, ['GOLD'], context) : [],
            note: gold
                ? `${ask} You may quote only the gold price in conditionalGold, and only as a conditional example after the question, in this form: "Could you confirm which metal you're interested in? If you mean the gold ${gold.name}, the price is €<price>." Never present gold as the answer or as the metal the customer wants. No other metal's price is given: do not quote, estimate or work one out.`
                : `${ask} No price is given for any metal: do not quote, estimate or work one out; only ask which metal.`,
        };
    }
}

function spotsOf(
    spots: QuotedSpot[],
    metals: Product['metalType'][],
    context: AiToolContext,
) {
    return spots
        .filter((s) => metals.includes(s.metalType))
        .map((s) => describeSpot(s, context.now));
}

/** 0.035 -> 3.5, to two decimals. */
const percent = (fraction: number) => Math.round(fraction * 10_000) / 100;

/** One product's figures, exactly as the dashboard table shows them. */
function priced(p: Product, quantity: number) {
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
        // The selling spread as the dashboard shows it: a percentage over spot, before VAT.
        premiumPercent: sellPriced ? percent(p.spreadSell) : null,
        vatRatePercent: percent(p.vatRate),
        buyback: buyPriced ? p.priceBuy : null,
        ...(sellPriced && buyPriced
            ? {}
            : {
                  note: `${sellPriced ? 'Buyback' : 'Selling price'} is not priced for this product. Tell the staff member it is not set; do not quote or estimate it.`,
              }),
        // Global stock across all branches, not a branch's own.
        inStock: p.stock > 0,
        ...(quantity > 1
            ? {
                  totalPrice: sellPriced ? p.priceSell * quantity : null,
                  totalBuyback: buyPriced ? p.priceBuy * quantity : null,
              }
            : {}),
    };
}
