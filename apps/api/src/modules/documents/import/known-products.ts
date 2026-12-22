import { normaliseProductText } from '@goldilocks/shared-types';
import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';

export interface KnownProduct {
    /** The product table's own name for it. */
    name: string;
    metal: string;
    refinery: string | null;
    weightLabel: string | null;
    purityPermille: number | null;
}

export const productKey = (s: string): string =>
    s.trim().replace(/\s+/g, ' ').toLowerCase();
export const toNumber = (
    d: { toString(): string } | null | undefined,
): number | null =>
    d === null || d === undefined ? null : Number(d.toString());

/** The product table by name and by confirmed alias, in the form names are compared in (see productKey). */
export async function knownProducts(
    prisma: PrismaService,
): Promise<Map<string, KnownProduct>> {
    const [products, aliases] = await Promise.all([
        prisma.salesProduct.findMany({
            select: {
                name: true,
                metal: true,
                refinery: true,
                weightLabel: true,
                purityPermille: true,
            },
        }),
        prisma.productAlias.findMany({
            where: { salesProductId: { not: null }, noProduct: false },
            select: {
                alias: true,
                salesProduct: {
                    select: {
                        name: true,
                        metal: true,
                        refinery: true,
                        weightLabel: true,
                        purityPermille: true,
                    },
                },
            },
        }),
    ]);
    const map = new Map<string, KnownProduct>();
    const add = (
        name: string,
        p: {
            name: string;
            metal: string;
            refinery: string | null;
            weightLabel: string | null;
            purityPermille: { toString(): string } | null;
        },
    ): void => {
        map.set(productKey(name), {
            name: p.name,
            metal: p.metal,
            refinery: p.refinery,
            weightLabel: p.weightLabel,
            purityPermille: toNumber(p.purityPermille),
        });
    };
    for (const a of aliases) if (a.salesProduct) add(a.alias, a.salesProduct);
    for (const p of products) add(p.name, p);
    return map;
}

/** The same words in any order, singular or plural: "Silver - 100 oz bar" and "100oz Silver Bars". */
const wordsKey = (s: string): string =>
    normaliseProductText(s)
        .split(' ')
        .map((w) => w.replace(/^(bar|coin)s$/, '$1'))
        .sort()
        .join(' ');

/** A product by its name or alias, else the only one whose name says the same words. */
export function findProduct(
    known: Map<string, KnownProduct>,
    name: string,
): KnownProduct | undefined {
    const exact = known.get(productKey(name));
    if (exact) return exact;
    const words = wordsKey(name);
    const same = new Map(
        [...known.values()]
            .filter((p) => wordsKey(p.name) === words)
            .map((p) => [p.name, p]),
    );
    return same.size === 1 ? [...same.values()][0] : undefined;
}
