import * as React from "react"
import type { Product } from "@/lib/types"
import { Button } from "@/components/ui/button.tsx"
import { usePricingTools } from "../context/pricing-tools-context"
import { RowDetailContext } from "./table/row-detail"

/**
 * Clicking a product name opens the shared pricing-tools panel (see
 * ../components/pricing-tools/pricing-tools-panel.tsx) on its Product tab,
 * in that product's metal mode. Behind `preview.v08` or `preview.v10` it opens the detail under the row instead.
 */
export function TableCellViewer({ item }: { item: Product }) {
    const { openWithProduct } = usePricingTools()
    const detail = React.useContext(RowDetailContext)

    return (
        <Button
            variant="link"
            className="text-foreground w-fit px-0 h-auto py-0 text-base font-medium text-left cursor-pointer"
            onClick={
                detail
                    ? (event) => {
                          detail.toggle()
                          // After a mouse click the name lets go of focus, so Enter and Space tick the highlighted row again.
                          if (event.detail > 0) event.currentTarget.blur()
                      }
                    : () => openWithProduct(item)
            }
            aria-expanded={detail?.open}
            data-own-keys={detail ? true : undefined}
        >
            {item.name}
        </Button>
    )
}
