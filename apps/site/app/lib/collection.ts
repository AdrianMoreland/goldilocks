import { BRANCHES, SUPPLIER_ORDER_DAYS, transferDays, type Branch, type BranchCode } from "../config/company";
import { estimateCollectionDate } from "./dates";
import type { StoreProduct } from "./store-types";

export type ReadyKind = "here" | "moved" | "supplier" | "unavailable";

export interface ReadyLine {
  product: StoreProduct;
  kind: ReadyKind;
  /** The branch an item is moved from. */
  from?: BranchCode;
  /** Earliest collection of this item, or null when it cannot be collected. */
  ready: Date | null;
}

export interface BranchReadiness {
  branch: Branch;
  lines: ReadyLine[];
  /** When everything can be collected: the latest line. Null when a line cannot be collected. */
  readyBy: Date | null;
}

/** The branch an item moves from: the holding branch with the shortest move, first in branch order on a tie. */
export function nearestSource(holders: readonly BranchCode[], to: BranchCode): BranchCode | undefined {
  return [...holders].sort((a, b) => transferDays(a, to) - transferDays(b, to))[0];
}

/**
 * Per-item ready lines for collecting at one branch. Items held there are ready after the branch's lead days; items
 * held elsewhere are moved (lead days plus the move); supplier orders take the supplier's longest quoted time first.
 * Weekends are skipped for business days; dates are estimates until the quote is confirmed.
 */
export function readinessAt(branch: Branch, products: StoreProduct[], now: Date): BranchReadiness {
  const lines = products.map((product): ReadyLine => {
    if (product.availability === "unavailable") return { product, kind: "unavailable", ready: null };
    if (product.branches.includes(branch.code)) return { product, kind: "here", ready: estimateCollectionDate(now, branch.collectionLeadDays) };
    const from = nearestSource(product.branches, branch.code);
    if (from) return { product, kind: "moved", from, ready: estimateCollectionDate(now, branch.collectionLeadDays + transferDays(from, branch.code)) };
    const supplierArrives = new Date(now.getTime() + SUPPLIER_ORDER_DAYS.max * 86_400_000);
    return { product, kind: "supplier", ready: estimateCollectionDate(supplierArrives, branch.collectionLeadDays) };
  });
  const readyBy = lines.some((l) => l.ready === null) ? null : lines.reduce<Date | null>((latest, l) => (latest === null || l.ready! > latest ? l.ready : latest), null);
  return { branch, lines, readyBy };
}

export const readinessForAll = (products: StoreProduct[], now: Date): BranchReadiness[] => BRANCHES.map((b) => readinessAt(b, products, now));

/** The branch where everything is ready soonest, first in branch order on a tie. */
export function soonestBranch(options: BranchReadiness[]): BranchCode | undefined {
  return [...options].filter((o) => o.readyBy).sort((a, b) => a.readyBy!.getTime() - b.readyBy!.getTime())[0]?.branch.code;
}
