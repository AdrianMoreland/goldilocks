import { getBranch, SUPPLIER_ORDER_DAYS } from "../config/company";
import { en } from "../i18n/en";
import type { StoreProduct } from "./store-types";

/** The stock badge: branch names only, never a count. "In stock · Dublin, Cork", "Supplier order · 7 to 10 days". */
export function stockLabel(product: Pick<StoreProduct, "availability" | "branches">): string {
  switch (product.availability) {
    case "in-stock": {
      const names = product.branches.flatMap((code) => getBranch(code)?.shortName ?? []);
      return names.length ? `${en.product.availability["in-stock"]} · ${names.join(", ")}` : en.product.availability["in-stock"];
    }
    case "supplier-order":
      return `${en.product.availability["supplier-order"]} · ${en.product.days(SUPPLIER_ORDER_DAYS.min, SUPPLIER_ORDER_DAYS.max)}`;
    default:
      return en.product.availability.unavailable;
  }
}
