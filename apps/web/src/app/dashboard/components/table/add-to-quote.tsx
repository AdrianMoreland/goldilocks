import * as React from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAddToQuote, type QuoteProduct } from "@/hooks/use-add-to-quote.hook"
import { cn } from "@/lib/utils"
import { useTradeStore } from "../../context/pricing-tools-context"

interface QuoteRows {
    has: (productId: number) => boolean
    add: (product: QuoteProduct) => void
}

const QuoteRowsContext = React.createContext<QuoteRows | null>(null)

/** Null with `preview.v09` off: the rows then have no button. */
export const useQuoteRows = () => React.useContext(QuoteRowsContext)

/** Gives the table what its buttons need. The table re-renders only when a product joins or leaves the list. */
export function QuoteRowsProvider({ children }: { children: React.ReactNode }) {
    const { items } = useTradeStore()
    const add = useAddToQuote()
    const listed = items.map((item) => item.productId).filter((id) => id !== null).sort().join(",")
    const value = React.useMemo<QuoteRows>(() => {
        const ids = new Set(listed.split(",").map(Number))
        return { has: (id) => ids.has(id), add: (product) => void add(product) }
    }, [listed, add])
    return <QuoteRowsContext.Provider value={value}>{children}</QuoteRowsContext.Provider>
}

/** The button on a table row, and the + on a phone row. */
export function AddToQuoteButton({ product, compact, className }: { product: QuoteProduct; compact?: boolean; className?: string }) {
    const quote = useQuoteRows()
    if (!quote) return null
    const label = quote.has(product.id) ? "Add another" : "Add to quote"
    return (
        <Button
            type="button"
            data-own-keys
            data-tour="add"
            size={compact ? "icon" : "sm"}
            aria-label={`${label}: ${product.name}`}
            title={label}
            className={cn("cursor-pointer font-bold", compact ? "size-[44px] shrink-0" : "h-8 min-w-30 pointer-coarse:h-[44px]", className)}
            onClick={() => quote.add(product)}
        >
            {compact ? <Plus aria-hidden className="size-5" /> : label}
        </Button>
    )
}
