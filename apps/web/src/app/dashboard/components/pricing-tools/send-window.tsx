import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query"
import { ChevronDown, Copy, Send } from "lucide-react"
import { toast } from "sonner"
import type { CompanyQuoteTemplate, TradeTransactionType } from "@goldilocks/shared-types"
import { useNotebookApi } from "@/api/notebook.api"
import { useMyPermissions } from "@/api/permissions.api"
import { useMyPreferences, useSettingsApi } from "@/api/settings.api"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { features, preview } from "@/config/features"
import { useAuth } from "@/contexts/auth-context"
import { useUserPreference } from "@/hooks/use-user-preference.hook"
import { trackAction } from "@/lib/activity"
import { keepKeyboardClosedOnTouch } from "@/lib/dialog-focus"
import { queryKeys } from "@/lib/query-keys"
import type { ListCart } from "@/lib/trade-list"
import { cn } from "@/lib/utils"
import { useSpotPrices } from "../../context/spot-prices-context"
import { buildCustomerMessage, type MessageChannel } from "../../utils/customer-message"
import { followUpNote } from "../../utils/follow-up-note"
import { quoteWording, writeMessageToClipboard } from "../../utils/quote-message"
import { CopyChoices, type CopyChoicesProps } from "./easy-copy-button"

export interface SendWindowProps extends CopyChoicesProps {
    cart: ListCart | undefined
    transactionType: TradeTransactionType
    /** Prices the same items from the other side of the trade, for messages that show Price and Buyback together. */
    fetchOtherSide: () => Promise<ListCart>
    /** True while a line or a new spot is still being priced: nothing is sent then. */
    pending: boolean
    /** Runs before the window opens (the stale-spot check); it calls `open` to carry on. */
    beforeOpen?: (open: () => void) => void
    disabled: boolean
}

const CHANNEL_LABEL: Record<MessageChannel, string> = { whatsapp: "WhatsApp", email: "Email" }

/** One window for sending a quote: every choice visible, the message as it will be pasted, and one Copy button. */
export function SendWindow({ cart, transactionType, fetchOtherSide, pending, beforeOpen, disabled, ...table }: SendWindowProps) {
    const [openedAt, setOpenedAt] = useState<number | null>(null)
    const unavailable = disabled || !cart || (!cart.lines.length && !("scrap" in cart))
    // Held here, not in the window: it must still be mounted when the choice is saved.
    const [lastChannel, setLastChannel] = useUserPreference<MessageChannel | null>("send-channel", null)

    // Fetched with the button, not with the window, so the wording is normally there when the window opens.
    const settingsApi = useSettingsApi()
    const template = useQuery({ queryKey: queryKeys.settings.quoteTemplate, queryFn: settingsApi.quoteTemplate, enabled: features.redesign, staleTime: 5 * 60_000 })

    const open = () => setOpenedAt(Date.now())
    return (
        <>
            <button
                type="button"
                disabled={unavailable}
                onClick={() => (beforeOpen ? beforeOpen(open) : open())}
                className="bg-primary text-primary-foreground flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
                <Send className="size-4" /> Send to customer
            </button>
            {openedAt !== null && (
                <SendDialog
                    {...table}
                    cart={cart}
                    transactionType={transactionType}
                    fetchOtherSide={fetchOtherSide}
                    pending={pending}
                    openedAt={openedAt}
                    template={template}
                    lastChannel={lastChannel}
                    onSent={setLastChannel}
                    onClose={() => setOpenedAt(null)}
                />
            )}
        </>
    )
}

type SendDialogProps = Omit<SendWindowProps, "beforeOpen" | "disabled"> & {
    openedAt: number
    template: UseQueryResult<CompanyQuoteTemplate>
    lastChannel: MessageChannel | null
    onSent: (channel: MessageChannel) => void
    onClose: () => void
}

/** Mounted only while open, so every choice but the channel starts afresh each time. */
function SendDialog({ cart, transactionType, fetchOtherSide, pending, openedAt, template, lastChannel, onSent, onClose, ...table }: SendDialogProps) {
    const { prefs } = useMyPreferences()
    const { user } = useAuth()
    const { can } = useMyPermissions()
    const { snapshotAt } = useSpotPrices()
    const notebookApi = useNotebookApi()
    const queryClient = useQueryClient()
    const [picked, setPicked] = useState<MessageChannel | null>(null)
    const [inStock, setInStock] = useState<boolean | null>(null)
    const [both, setBoth] = useState(false)
    const [customer, setCustomer] = useState("")
    const [remind, setRemind] = useState(false)
    const [more, setMore] = useState(false)
    const [busy, setBusy] = useState(false)
    const [other, setOther] = useState<{ of: ListCart; by: SendWindowProps["fetchOtherSide"]; cart?: ListCart } | null>(null)

    // A default channel in Settings wins; without one, the channel used last.
    const channel = picked ?? (features.redesign ? prefs.quote.defaultChannel : null) ?? lastChannel ?? "whatsapp"
    const isPrice = transactionType === "buying"
    const selectedLabel = isPrice ? "Price" : "Buyback"
    const otherLabel = isPrice ? "Buyback" : "Price"

    // The other side belongs to one exact list and one way of pricing it (product defaults, market modes): a change
    // to either prices it again.
    useEffect(() => {
        if (!both || pending || !cart) return
        let current = true
        fetchOtherSide().then(
            (priced) => current && setOther({ of: cart, by: fetchOtherSide, cart: priced }),
            () => current && setOther({ of: cart, by: fetchOtherSide }),
        )
        return () => {
            current = false
        }
    }, [both, pending, cart, fetchOtherSide])

    const otherSide = both && other && other.of === cart && other.by === fetchOtherSide ? other : null
    const otherFailed = otherSide !== null && !otherSide.cart
    // Stock only matters when the customer is buying from us.
    const needsStock = isPrice && inStock === null

    const loadingWording = template.isLoading
    const buildWith = useCallback(
        (cart: ListCart, otherCart: ListCart | undefined) => {
            const wording = features.redesign
                ? quoteWording(template.data, user?.firstName, snapshotAt ?? openedAt, prefs.quote.signOff)
                : undefined
            return buildCustomerMessage({
                channel,
                transactionType,
                inStock: inStock ?? true,
                cart,
                otherCart,
                customer,
                wording,
            })
        },
        [template.data, user?.firstName, snapshotAt, openedAt, prefs.quote.signOff, channel, transactionType, inStock, customer],
    )
    // The preview shows this object and Copy writes this text.
    const message = useMemo(
        () => (!cart || pending || needsStock || loadingWording || (both && !otherSide?.cart) ? null : buildWith(cart, otherSide?.cart)),
        [cart, pending, needsStock, loadingWording, both, otherSide, buildWith],
    )

    const waiting = pending
        ? "Still repricing - one moment."
        : needsStock
          ? "Choose In stock or Not in stock to see the message."
          : loadingWording
            ? "Loading the company wording..."
            : preview.v05 && !cart
            ? "A line has no price. Close this and check the quote."
            : otherFailed
            ? `Couldn't build the message with both prices. Try "${selectedLabel} only", or check your connection.`
            : "Pricing both sides..."

    const copy = async () => {
        // Just after a spot is typed or a line added, the cart can still be the one priced before it.
        if (pending) {
            toast.info("Still repricing - try again in a moment.")
            return
        }
        if (!message || !cart) return
        setBusy(true)
        // Both prices are worked out again at the click, as the old button did. If the figures moved, they are shown
        // first: nothing is copied that was not on screen.
        if (both) {
            try {
                const fresh = await fetchOtherSide()
                if (buildWith(cart, fresh).text !== message.text) {
                    setOther({ of: cart, by: fetchOtherSide, cart: fresh })
                    toast.info("Prices have changed - check the message, then copy it.")
                    setBusy(false)
                    return
                }
            } catch {
                toast.error(`Couldn't build the message with both prices. Try "${selectedLabel} only", or check your connection.`)
                setBusy(false)
                return
            }
        }
        try {
            await writeMessageToClipboard(message.text, message.html)
        } catch {
            toast.error("Couldn't copy - your browser blocked clipboard access")
            setBusy(false)
            return
        }
        onSent(channel)
        toast.success(`${CHANNEL_LABEL[channel]} message copied - paste it into your reply`)
        trackAction("price.copy", `${CHANNEL_LABEL[channel]} message`)
        if (remind) {
            notebookApi.create(followUpNote(cart, transactionType, channel)).then(
                () => {
                    void queryClient.invalidateQueries({ queryKey: queryKeys.notebook.all })
                    toast.success("Follow-up saved in your notebook")
                },
                () => toast.error("The message is copied, but the follow-up could not be saved"),
            )
        }
        onClose()
    }

    return (
        <Dialog open onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto p-4 sm:max-w-xl sm:p-6"
                showCloseButton={false}
                onOpenAutoFocus={keepKeyboardClosedOnTouch}
            >
                <DialogHeader className="flex-row items-start justify-between gap-3 text-left">
                    <div className="flex flex-col gap-1">
                        <DialogTitle>Send to customer</DialogTitle>
                        <DialogDescription>Copy the message, then paste it into your reply. Nothing is sent from here.</DialogDescription>
                    </div>
                    <button type="button" onClick={onClose} className="hover:bg-muted min-h-[44px] shrink-0 cursor-pointer rounded-full border px-4 text-sm font-semibold">
                        Close
                    </button>
                </DialogHeader>

                <Options label="Reply by">
                    {(["whatsapp", "email"] as const).map((option) => (
                        <Option key={option} active={channel === option} onClick={() => setPicked(option)}>
                            {CHANNEL_LABEL[option]}
                        </Option>
                    ))}
                </Options>
                {isPrice && (
                    <Options label="Stock">
                        <Option active={inStock === true} onClick={() => setInStock(true)}>
                            In stock
                        </Option>
                        <Option active={inStock === false} onClick={() => setInStock(false)}>
                            Not in stock
                        </Option>
                    </Options>
                )}
                <Options label="Prices">
                    <Option active={!both} onClick={() => setBoth(false)}>
                        {selectedLabel} only
                    </Option>
                    <Option active={both} onClick={() => setBoth(true)}>
                        {selectedLabel} and {otherLabel}
                    </Option>
                </Options>

                <label className="flex flex-col gap-1 text-xs font-semibold">
                    Customer name (optional, not saved)
                    <Input value={customer} onChange={(e) => setCustomer(e.target.value)} autoComplete="off" className="h-[44px] text-sm font-normal" />
                </label>

                <section aria-label="Message preview" className="shrink-0">
                    {!message ? (
                        <p role="status" className="text-muted-foreground rounded-xl border border-dashed p-3 text-sm">
                            {waiting}
                        </p>
                    ) : message.html && typeof ClipboardItem !== "undefined" ? (
                        // Our own builder escapes every value. White as in a mail program, whatever the theme.
                        <div className="max-h-[35dvh] overflow-auto rounded-xl border bg-white p-3 text-black" dangerouslySetInnerHTML={{ __html: message.html }} />
                    ) : (
                        <div className="bg-muted/40 max-h-[35dvh] overflow-auto rounded-xl border p-3 text-sm break-words whitespace-pre-wrap">{message.text}</div>
                    )}
                </section>

                {can("page.notebook") && (
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                        <Checkbox checked={remind} onCheckedChange={(value) => setRemind(value === true)} />
                        Remind me to follow up (saves a note with the quote)
                    </label>
                )}

                <button
                    type="button"
                    disabled={busy || (!message && !pending)}
                    onClick={() => void copy()}
                    className="bg-primary text-primary-foreground flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Copy className="size-4" /> Copy message
                </button>

                <button
                    type="button"
                    aria-expanded={more}
                    onClick={() => setMore(!more)}
                    className="text-muted-foreground hover:text-foreground flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 text-sm font-semibold"
                >
                    More ways to copy <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} />
                </button>
                {more && (
                    <div className="flex shrink-0 flex-col gap-2">
                        <p className="text-muted-foreground text-xs">Copy as a table, or as trade sheet rows.</p>
                        <CopyChoices {...table} onChosen={onClose} />
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}

function Options({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div role="group" aria-label={label} className="flex shrink-0 items-center gap-2">
            <span className="w-16 shrink-0 text-xs font-semibold">{label}</span>
            <div className="grid flex-1 grid-cols-2 gap-2">{children}</div>
        </div>
    )
}

function Option({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                "min-h-[44px] cursor-pointer rounded-xl border px-2 text-sm font-semibold transition-colors",
                active ? "border-primary bg-primary/10 text-foreground ring-primary ring-1" : "text-muted-foreground hover:bg-muted",
            )}
        >
            {children}
        </button>
    )
}
