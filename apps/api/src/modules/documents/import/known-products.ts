import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';

export interface KnownProduct {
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
            metal: string;
            refinery: string | null;
            weightLabel: string | null;
            purityPermille: { toString(): string } | null;
        },
    ): void => {
        map.set(productKey(name), {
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
