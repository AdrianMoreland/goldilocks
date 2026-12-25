import { useState, type ReactNode } from "react"
import { ArrowLeftRight, FileSpreadsheet, Table2, Tag } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { PriceScope } from "../table/clipboard-table"
import type { MetalType } from "@/lib/types"
import { formatMetalName } from "../../utils/formatters"

export interface CopyChoicesProps {
    /** True in Price mode (the customer buying), false in Buyback mode: decides which side is named first. */
    isPrice: boolean
    onCopy: (scope: PriceScope) => void
    /** True when no table rows are ticked: the two table choices are greyed out. */
    tableDisabled?: boolean
    /** Copies the Trade tool's cart as trade sheet rows; the choice is left out when not given. */
    onCopyTradeSheet?: (metal: MetalType) => void
    /** The metals in the list: each goes to its own trade sheet tab, so with several there is a choice per metal. */
    tradeSheetMetals?: MetalType[]
    /** Which tab the trade sheet rows are for: sales in Price mode, purchases in Buyback mode. */
    tradeSheetTarget?: "sales" | "purchases"
}

interface EasyCopyButtonProps extends CopyChoicesProps {
    disabled: boolean
    /** Runs before the choices open (the stale-spot check); it calls `open` to carry on. */
    beforeOpen?: (open: () => void) => void
}

/** The table and trade sheet choices, shared by Easy Copy and the "Send to customer" window. */
export function CopyChoices({ isPrice, onCopy, tableDisabled, onCopyTradeSheet, tradeSheetTarget = "sales", tradeSheetMetals = [], onChosen }: CopyChoicesProps & { onChosen: () => void }) {
    const selected = isPrice ? "Price" : "Buyback"
    const other = isPrice ? "Buyback" : "Price"

    const choose = (scope: PriceScope) => {
        onChosen()
        onCopy(scope)
    }

    return (
        <>
            <Choice
                icon={<Tag className="size-4" />}
                label={`${selected} only`}
                hint={isPrice ? "What the customer would pay" : "What we would pay the customer"}
                disabled={tableDisabled}
                onClick={() => choose({ price: isPrice, buyback: !isPrice })}
            />
            <Choice
                icon={<ArrowLeftRight className="size-4" />}
                label={`${selected} and ${other}`}
                hint="Both sides, side by side"
                disabled={tableDisabled}
                onClick={() => choose({ price: true, buyback: true })}
            />
            {onCopyTradeSheet &&
                tradeSheetMetals.map((metal) => {
                    const name = formatMetalName(metal)
                    const tab = `IE ${name}${tradeSheetTarget === "purchases" ? " purchases" : ""}`
                    return (
                        <Choice
                            key={metal}
                            icon={<FileSpreadsheet className="size-4" />}
                            label={tradeSheetMetals.length > 1 ? `Trade sheet: ${name}` : "Trade sheet"}
                            hint={`One row per product, to paste in column A of the ${tab} tab`}
                            onClick={() => {
                                onChosen()
                                onCopyTradeSheet(metal)
                            }}
                        />
                    )
                })}
        </>
    )
}

/** Easy Copy: asks which prices the copied table should show, then hands the choice to `onCopy`. */
export function EasyCopyButton({ disabled, beforeOpen, ...choices }: EasyCopyButtonProps) {
    const [open, setOpen] = useState(false)

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                if (next && beforeOpen) beforeOpen(() => setOpen(true))
                else setOpen(next)
            }}
        >
            <PopoverTrigger asChild>
                <button
                    type="button"
                    disabled={disabled}
                    className="border-border bg-card hover:bg-muted flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Table2 className="size-4" /> Easy Copy
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 rounded-2xl p-3" align="center">
                <div className="flex flex-col gap-2">
                    <p className="text-sm font-bold">What should it copy?</p>
                    <CopyChoices {...choices} onChosen={() => setOpen(false)} />
                </div>
            </PopoverContent>
        </Popover>
    )
}

function Choice({ icon, label, hint, onClick, disabled }: { icon: ReactNode; label: string; hint: string; onClick: () => void; disabled?: boolean }) {
    return (
        <button type="button" onClick={onClick} disabled={disabled} className="hover:bg-muted flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent">
            <span className="text-muted-foreground">{icon}</span>
            <span className="flex flex-col">
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-muted-foreground text-xs">{hint}</span>
            </span>
        </button>
    )
}
