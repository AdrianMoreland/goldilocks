import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { preview } from "@/config/features"
import { CustomerMessageButton } from "./customer-message-button"
import { EasyCopyButton, type CopyChoicesProps } from "./easy-copy-button"
import { SendWindow, type SendWindowProps } from "./send-window"

type CustomerActionsProps = Omit<SendWindowProps, keyof CopyChoicesProps | "disabled"> &
    Omit<CopyChoicesProps, "tableDisabled" | "isPrice"> & {
        /** True while the list has nothing priced to copy. */
        disabled: boolean
    }

/** How a quote leaves the Trade tool: one "Send to customer" window (card V-11), or the two buttons it replaces. */
export function CustomerActions({ cart, transactionType, fetchOtherSide, pending, beforeOpen, disabled, ...table }: CustomerActionsProps) {
    const isPrice = transactionType === "buying"
    const message = { cart, transactionType, fetchOtherSide, pending, beforeOpen }
    if (preview.v11) return <SendWindow {...message} {...table} isPrice={isPrice} disabled={disabled} />

    return (
        <>
            <Tooltip>
                <TooltipTrigger asChild>
                    {/* A span carries the tooltip because a disabled button swallows hover events. */}
                    <span className="flex">
                        <EasyCopyButton {...table} disabled={disabled} tableDisabled={disabled} isPrice={isPrice} beforeOpen={beforeOpen} />
                    </span>
                </TooltipTrigger>
                <TooltipContent side="top">Copy every product in the list as a table, or one metal as trade sheet rows</TooltipContent>
            </Tooltip>

            <CustomerMessageButton {...message} />
        </>
    )
}
