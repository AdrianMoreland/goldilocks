import { classifyTab } from '@goldilocks/shared-types';
import type { Prisma } from '../../../prisma/generated/client';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
    amountAgrees,
    amountExact,
    MAX_SUGGESTIONS,
    WINDOW_AFTER_DAYS,
    WINDOW_BEFORE_DAYS,
} from './shipment-matcher';

type Db = Prisma.TransactionClient | PrismaService;

/** A private seller's receipt line (receipt no. and BC item) to the gold purchase row it was entered on. */
export const RECEIPT_LOT_LINK = {
    linkType: 'bc_receipt_lot',
    fromTable: 'bc_receipts',
    toTable: 'purchase_lots',
} as const;

/** A company's whole receipt to the supplier invoice it delivers. */
export const RECEIPT_INVOICE_LINK = {
    linkType: 'bc_receipt_supplier_invoice',
    fromTable: 'bc_receipts',
    toTable: 'supplier_invoices',
} as const;

const DAY = 86_400_000;

/** BC vendor cards of people; every other vendor number is a company. */
const PRIVATE_VENDOR = /^PRV/i;

/** What one link stores for a purchase row: the workbook key when it has one, else its id. */
export function lotLinkKey(l: {
    id: number;
    sourceKey: string | null;
}): string {
    return l.sourceKey ?? `lot#${l.id}`;
}

/**
 * A purchase row stored as lot#id gets a workbook key later. Both forms of each key given here map to the one the row
 * is linked by now, so a link made under the old form still counts.
 */
export async function currentLotKeys(
    db: Db,
    keys: readonly string[],
): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (keys.length === 0) return out;
    const ids = keys
        .map((k) => /^lot#(\d+)$/.exec(k)?.[1])
        .filter((x): x is string => x !== undefined)
        .map(Number);
    for (const l of await db.purchaseLot.findMany({
        where: {
            OR: [{ sourceKey: { in: [...keys] } }, { id: { in: ids } }],
        },
        select: { id: true, sourceKey: true },
    })) {
        out.set(`lot#${l.id}`, lotLinkKey(l));
        if (l.sourceKey) out.set(l.sourceKey, l.sourceKey);
    }
    return out;
}

export interface Purchase {
    /** Matched by the seller's name only: a namesake's row looks the same, so it is never linked unasked. */
    byName?: boolean;
    /** The key a link would store. */
    key: string;
    qty: number | null;
    amount: number | null;
    date: Date | null;
}

export type ReceiptDecision =
    | { outcome: 'LINK'; key: string }
    /** `keys` are offered in the Review tab; `fits` is every purchase the receipt could be. */
    | { outcome: 'SUGGEST'; keys: string[]; fits: string[]; note: string }
    | { outcome: 'NONE' };

interface Received {
    qty: number;
    /** BC cost; 0 while the receipt is not invoiced. */
    amount: number;
    date: Date | null;
}

/** Dated up to 120 days before the receipt, or 3 after. Null when either side has no date. */
function inWindow(
    purchase: Date | null,
    received: Date | null,
): boolean | null {
    if (!purchase || !received) return null;
    const days = (purchase.getTime() - received.getTime()) / DAY;
    return days >= -WINDOW_BEFORE_DAYS && days <= WINDOW_AFTER_DAYS;
}

function toCent(a: number | null, b: number): boolean {
    return a !== null && b > 0 && Math.abs(a - b) < 0.01;
}

/** Within €1 or 0.5%, no VAT either way. */
function close(a: number | null, b: number): boolean {
    return a !== null && b > 0 && Math.abs(a - b) <= Math.max(1, b * 0.005);
}

function decide(
    line: Received,
    pool: readonly Purchase[],
    exact: (p: Purchase) => boolean,
    near: (p: Purchase) => boolean,
): ReceiptDecision {
    const sure = pool.filter(exact);
    if (sure.length === 1 && !sure[0].byName)
        return { outcome: 'LINK', key: sure[0].key };
    const some = sure.length > 1 ? sure : pool.filter(near);
    if (some.length === 0) return { outcome: 'NONE' };
    const gap = (p: Purchase) =>
        p.date && line.date
            ? Math.abs(p.date.getTime() - line.date.getTime())
            : Number.MAX_SAFE_INTEGER;
    const fits = [...some].sort((a, b) => gap(a) - gap(b)).map((p) => p.key);
    return {
        outcome: 'SUGGEST',
        keys: fits.slice(0, MAX_SUGGESTIONS),
        fits,
        note:
            some.length > 1
                ? 'SEVERAL_PURCHASES_FIT'
                : sure.length === 1
                  ? 'NAME_ONLY'
                  : 'NOT_EXACT',
    };
}

/**
 * A private seller's receipt line against that seller's purchase rows (the pool is already that seller's). Linked
 * only when one row has the same quantity and the amount to the cent, within the date window; a row with the same
 * quantity or a close amount, or matched by the seller's name only, is suggested.
 */
export function decidePrivate(
    line: Received,
    pool: readonly Purchase[],
): ReceiptDecision {
    const dated = pool.filter((p) => inWindow(p.date, line.date) !== false);
    return decide(
        line,
        dated,
        (p) =>
            p.qty === line.qty &&
            toCent(p.amount, line.amount) &&
            inWindow(p.date, line.date) === true,
        (p) => p.qty === line.qty || close(p.amount, line.amount),
    );
}

/**
 * A company receipt against supplier invoices. BC gives no supplier name or invoice number, so the invoice must be
 * inside the date window and agree on the amount: to the cent with the same quantity to link, else suggested.
 */
export function decideCompany(
    line: Received,
    pool: readonly Purchase[],
): ReceiptDecision {
    const dated = pool.filter((p) => inWindow(p.date, line.date) === true);
    return decide(
        line,
        dated,
        (p) => p.qty === line.qty && amountExact(p.amount, line.amount),
        (p) =>
            amountExact(p.amount, line.amount) ||
            (p.qty === line.qty && amountAgrees(p.amount, line.amount)),
    );
}

export interface ReceiptMatchCounts {
    /** Receipts (or private receipt lines) linked to the one purchase that fits exactly. */
    linked: number;
    /** With purchases suggested in the Review tab. */
    suggested: number;
    /** With nothing that fits. */
    unmatched: number;
}

interface Line extends Received {
    fromKey: string;
    receiptNo: string;
    /** Private seller; null for a company receipt. */
    sellerId: number | null;
    productId: number | null;
}

/** One line per (receipt, item) for a private seller, one per receipt for a company. */
async function receiptLines(db: Db, done: Set<string>): Promise<Line[]> {
    const receipts = await db.bcReceipt.findMany({
        where: { missingFromImport: false },
        select: {
            no: true,
            vendorNo: true,
            sellerId: true,
            documentDate: true,
        },
    });
    if (receipts.length === 0) return [];
    const byNo = new Map(receipts.map((r) => [r.no, r]));
    const ledger = await db.bcLedgerEntry.findMany({
        where: {
            documentNo: { in: receipts.map((r) => r.no) },
            entryType: 'Purchase',
        },
        select: {
            documentNo: true,
            itemNo: true,
            quantity: true,
            costAmount: true,
            postingDate: true,
        },
    });
    const items = await db.bcItem.findMany({
        where: { itemNo: { in: [...new Set(ledger.map((l) => l.itemNo))] } },
        select: { itemNo: true, productId: true },
    });
    const productOf = new Map(items.map((i) => [i.itemNo, i.productId]));

    const lines = new Map<string, Line>();
    for (const l of ledger) {
        const r = byNo.get(l.documentNo);
        if (!r) continue;
        const person =
            r.sellerId != null || PRIVATE_VENDOR.test(r.vendorNo ?? '');
        const fromKey = person ? `${r.no}|${l.itemNo}` : r.no;
        if (done.has(fromKey)) continue;
        const line = lines.get(fromKey) ?? {
            fromKey,
            receiptNo: r.no,
            sellerId: person ? (r.sellerId ?? 0) : null,
            productId: person ? (productOf.get(l.itemNo) ?? null) : null,
            date: r.documentDate ?? l.postingDate ?? null,
            qty: 0,
            amount: 0,
        };
        line.qty += Number(l.quantity);
        line.amount += Number(l.costAmount ?? 0);
        lines.set(fromKey, line);
    }
    // A line that nets to nothing or less is a return or a correction, not a purchase.
    return [...lines.values()].filter((l) => l.qty > 0);
}

/** The gold purchase rows of each private seller on the receipts, matched by id or by the name on the row. */
async function sellerPurchases(db: Db, sellerIds: number[]) {
    const out = new Map<number, (Purchase & { productId: number | null })[]>();
    if (sellerIds.length === 0) return out;
    const sellers = await db.customer.findMany({
        where: { id: { in: sellerIds } },
        select: { id: true, name: true },
    });
    const lots = await db.purchaseLot.findMany({
        where: { metal: 'GOLD', missingFromImport: false },
        select: {
            id: true,
            sourceKey: true,
            sourceTab: true,
            sellerId: true,
            client: true,
            qty: true,
            pricePaid: true,
            received: true,
            datePaid: true,
            productId: true,
        },
    });
    const goldPurchases = lots.filter(
        (l) =>
            classifyTab(l.sourceTab).kind === 'IE_GOLD_PURCHASES' ||
            classifyTab(l.sourceTab, 'BACKFILL').kind === 'IE_GOLD_PURCHASES',
    );
    for (const s of sellers) {
        const name = s.name.trim().toLowerCase();
        out.set(
            s.id,
            goldPurchases
                .filter((l) =>
                    l.sellerId == null
                        ? l.client.trim().toLowerCase() === name
                        : l.sellerId === s.id,
                )
                .map((l) => ({
                    key: lotLinkKey(l),
                    qty: l.qty,
                    amount: l.pricePaid == null ? null : Number(l.pricePaid),
                    date: l.received ?? l.datePaid ?? null,
                    productId: l.productId,
                    byName: l.sellerId == null,
                })),
        );
    }
    return out;
}

/**
 * Each supplier invoice with what it holds: its purchase rows, plus sales bought straight from it (no purchase row).
 * A quantity or amount is unknown when any row lacks it.
 */
async function invoicePurchases(db: Db): Promise<Purchase[]> {
    const [invoices, lots, trades] = await Promise.all([
        db.supplierInvoice.findMany({
            where: { missingFromImport: false },
            select: {
                id: true,
                sourceKey: true,
                firstDate: true,
                lastDate: true,
            },
        }),
        db.purchaseLot.findMany({
            where: {
                supplierInvoiceId: { not: null },
                missingFromImport: false,
            },
            select: { supplierInvoiceId: true, qty: true, pricePaid: true },
        }),
        db.trade.findMany({
            where: {
                supplierInvoiceId: { not: null },
                lotId: null,
                lotKey: null,
                state: { not: 'QUOTE' },
                missingFromImport: false,
            },
            select: { supplierInvoiceId: true, qty: true, cost: true },
        }),
    ]);
    const rows = new Map<
        number,
        { qty: number | null; amount: number | null }[]
    >();
    const add = (id: number, qty: number | null, amount: unknown) =>
        (rows.get(id) ?? rows.set(id, []).get(id)!).push({
            qty,
            amount: amount == null ? null : Number(amount),
        });
    for (const l of lots) add(l.supplierInvoiceId!, l.qty, l.pricePaid);
    for (const t of trades) add(t.supplierInvoiceId!, t.qty, t.cost);
    const total = (values: (number | null)[]) =>
        values.length === 0 || values.some((v) => v === null)
            ? null
            : Math.round(values.reduce<number>((n, v) => n + v!, 0) * 100) /
              100;
    return invoices.map((i) => {
        const held = rows.get(i.id) ?? [];
        return {
            key: i.sourceKey,
            qty: total(held.map((r) => r.qty)),
            amount: total(held.map((r) => r.amount)),
            date: i.lastDate ?? i.firstDate,
        };
    });
}

/**
 * Matches the BC receipts that have no purchase yet. BC receipts carry no reference, so this is by seller, quantity
 * and amount. A receipt is linked only when no other receipt, waiting in review or not, could be the same purchase.
 * Only adds links; no purchase row, invoice or receipt is changed. Writes nothing when `dry`.
 */
export async function matchReceipts(
    db: Db,
    dry: boolean,
): Promise<ReceiptMatchCounts> {
    const counts: ReceiptMatchCounts = {
        linked: 0,
        suggested: 0,
        unmatched: 0,
    };
    const stored = await db.entityLink.findMany({
        where: {
            linkType: {
                in: [RECEIPT_LOT_LINK.linkType, RECEIPT_INVOICE_LINK.linkType],
            },
        },
        select: { linkType: true, fromKey: true, toKey: true, status: true },
    });
    const current = await currentLotKeys(
        db,
        stored
            .filter((l) => l.linkType === RECEIPT_LOT_LINK.linkType)
            .map((l) => l.toKey),
    );
    const existing = stored.map((l) => ({
        ...l,
        toKey: current.get(l.toKey) ?? l.toKey,
    }));
    const confirmed = existing.filter((l) => l.status === 'CONFIRMED');
    const pending = existing.filter((l) => l.status === 'PENDING');
    // Receipts waiting in review are still weighed, as they claim purchases, but nothing new is written for them.
    const waiting = new Set(pending.map((l) => l.fromKey));
    const lines = await receiptLines(
        db,
        new Set(confirmed.map((l) => l.fromKey)),
    );
    if (lines.every((l) => waiting.has(l.fromKey))) return counts;

    // A purchase already linked is not offered again, and nor is a pair a person rejected.
    const taken = new Set(confirmed.map((l) => l.toKey));
    const rejected = new Set(
        existing
            .filter((l) => l.status === 'REJECTED')
            .map((l) => `${l.fromKey}\u0001${l.toKey}`),
    );
    const sellers = await sellerPurchases(db, [
        ...new Set(lines.map((l) => l.sellerId).filter((id) => !!id)),
    ] as number[]);
    const invoices = lines.some((l) => l.sellerId === null)
        ? await invoicePurchases(db)
        : [];

    const decided = lines.map((line) => {
        const free = (p: Purchase) =>
            !taken.has(p.key) && !rejected.has(`${line.fromKey}\u0001${p.key}`);
        const d =
            line.sellerId === null
                ? decideCompany(line, invoices.filter(free))
                : decidePrivate(
                      line,
                      (sellers.get(line.sellerId) ?? []).filter(
                          (p) =>
                              free(p) &&
                              (line.productId === null ||
                                  p.productId === null ||
                                  p.productId === line.productId),
                      ),
                  );
        return { line, d };
    });

    // Which receipts could be each purchase: by what fits now, and by what is already offered in review.
    const claims = new Map<string, Set<string>>();
    const claim = (key: string, fromKey: string) =>
        (claims.get(key) ?? claims.set(key, new Set()).get(key)!).add(fromKey);
    for (const l of pending) claim(l.toKey, l.fromKey);
    for (const { line, d } of decided) {
        if (d.outcome === 'NONE') continue;
        for (const key of d.outcome === 'LINK' ? [d.key] : d.fits)
            claim(key, line.fromKey);
    }

    const links: Prisma.EntityLinkCreateManyInput[] = [];
    for (const { line, d } of decided) {
        if (waiting.has(line.fromKey)) continue;
        if (d.outcome === 'NONE') {
            counts.unmatched++;
            continue;
        }
        const type =
            line.sellerId === null ? RECEIPT_INVOICE_LINK : RECEIPT_LOT_LINK;
        const method =
            line.sellerId === null ? 'QTY_AMOUNT_DATE' : 'SELLER_QTY_AMOUNT';
        if (d.outcome === 'LINK' && claims.get(d.key)!.size === 1) {
            counts.linked++;
            links.push({
                ...type,
                fromKey: line.fromKey,
                toKey: d.key,
                method,
                confidence: 'EXACT',
                status: 'CONFIRMED',
                confirmedBy: 'import',
                confirmedAt: new Date(),
            });
            continue;
        }
        counts.suggested++;
        for (const toKey of d.outcome === 'LINK' ? [d.key] : d.keys)
            links.push({
                ...type,
                fromKey: line.fromKey,
                toKey,
                method,
                confidence: 'PROBABLE',
                status: 'PENDING',
                note: d.outcome === 'LINK' ? 'SEVERAL_RECEIPTS_FIT' : d.note,
            });
    }
    if (!dry && links.length)
        await db.entityLink.createMany({ data: links, skipDuplicates: true });
    return counts;
}
