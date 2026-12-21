import { unitSpec } from '@goldilocks/shared-types';

/** The notes for weight or purity filled in from a product's usual specification, so staff can check them. */
export function assumedNotes(line: Parameters<typeof unitSpec>[0]): string[] {
    const { weight, purityPermille, assumed } = unitSpec(line);
    return assumed.map((what) =>
        what === 'purity'
            ? `"${line.itemName}": purity ${purityPermille} is assumed as usual for this product.`
            : `"${line.itemName}": a weight of ${weight?.value} ${weight?.unit} is assumed as usual for this coin.`,
    );
}
