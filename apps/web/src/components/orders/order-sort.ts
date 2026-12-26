import type { OrderRow } from "@goldilocks/shared-types"

/** Orders have no collection date, so the oldest sale comes first. */
export const oldestFirst = (a: OrderRow, b: OrderRow) => (a.date ?? "").localeCompare(b.date ?? "") || a.id - b.id
