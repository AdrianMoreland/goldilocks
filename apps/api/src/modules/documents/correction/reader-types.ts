import type { InvoiceModel } from '@goldilocks/shared-types';
import type { Span } from './content';

export interface LineSpans {
    /** The row number at the left of the product row. */
    number: Span;
    item: Span;
    amount: Span;
    /** Description lines under the product name. Empty when there is none. */
    notes: Span[];
    /** Serial number lines, after the "Serial numbers:" label. Empty when there are none. */
    serials: Span[];
    /** The "1.00 x 7,575.00" spans on the row under the product name. */
    quantity: Span[];
    /** Baseline of the product row. */
    y: number;
    /** Other spans of the row that a layout reads (a purchase order's quantity, rate and VAT). */
    extras?: { quantity: Span; rate: Span; vatRate: Span };
}

export interface InvoiceLayout {
    lines: LineSpans[];
    /** Every span on the page, for measuring free space. */
    all: Span[];
    pageHeight: number;
}

export interface ReadInvoice {
    model: InvoiceModel;
    layout: InvoiceLayout;
}
