import { toCsv } from "@goldilocks/shared-types"
import { downloadTextFile } from "@/lib/download"
import { cellValue, toExportableColumnIds } from "./clipboard-table"
import { productColumnLabels } from "./product-columns"
import type { DisplayProduct } from "./product-grouping"

/** The table as CSV: the rows and columns given, in that order, each figure written as the screen shows it. */
export function buildProductCsv(products: DisplayProduct[], visibleColumnIds: string[]): string {
    const columnIds = toExportableColumnIds(visibleColumnIds)
    const csv = toCsv(
        columnIds.map((id) => productColumnLabels[id] ?? id),
        // Weight has two decimals in the table (one in a copied quote): the file follows the table.
        products.map((p) => columnIds.map((id) => (id === "weight" ? `${p.weight.toFixed(2)}g` : cellValue(p, id)))),
    )
    // toCsv guards text that looks like a formula; a negative percentage is a figure and stays as shown.
    return csv.replace(/(^|,)'(-\d+\.\d{2}%)(?=,|\r|$)/gm, "$1$2")
}

export function productCsvFilename(metal: string, cardFee: boolean, now = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0")
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    return `products-${metal}${cardFee ? "-incl-card-fee" : ""}-${date}.csv`
}

export function downloadProductCsv(products: DisplayProduct[], visibleColumnIds: string[], metal: string, cardFee: boolean) {
    downloadTextFile(productCsvFilename(metal, cardFee), buildProductCsv(products, visibleColumnIds))
}
