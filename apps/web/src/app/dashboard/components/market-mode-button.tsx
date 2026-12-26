import { Activity, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { usePricingSettings, type MarketMode } from "../context/pricing-settings-context"

const MODES: { key: MarketMode; label: string; sentence: string }[] = [
    { key: "weekend", label: "Weekend", sentence: "Widens the gap between Buyback and Price while markets are closed." },
    { key: "volatile", label: "Volatile", sentence: "Widens the gap between Buyback and Price while prices move fast." },
    { key: "shortage", label: "Metal Shortage", sentence: "Raises the Price and brings the Buyback closer to spot while metal is scarce. At the standard figures, platinum and palladium do not move." },
]

const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

/**
 * The market mode, always on show at the top of Pricing. A manager or admin opens it to switch modes; everyone else
 * reads it. The server enforces that rule, so hiding the switches here is only tidiness.
 */
export function MarketModeButton({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const { modes, modesKnown, modesUnavailable, savingModes, canChangeModes, modeChangedBy, modeChangedAt, toggleMode } = usePricingSettings()

    const on = MODES.filter((mode) => modes[mode.key]).map((mode) => mode.label)
    const state = modesKnown ? on.join(" + ") || "Standard" : modesUnavailable ? "not loaded" : "loading…"
    const label = (
        <>
            <Activity aria-hidden />
            <span>Market mode: <span className="font-semibold">{state}</span></span>
        </>
    )

    return (
        <div className="bg-background flex shrink-0 justify-center border-b px-4 py-1">
            {canChangeModes ? (
                <Popover open={open} onOpenChange={onOpenChange}>
                    <PopoverTrigger asChild>
                        <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 cursor-pointer whitespace-normal phone:min-h-[44px]">
                            {label}
                            <ChevronDown aria-hidden />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent aria-label="Market mode" className="flex max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2 overflow-y-auto p-3">
                        {MODES.map((mode) => (
                            <label key={mode.key} className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-md border p-3">
                                <span>
                                    <span className="block text-sm font-medium">{mode.label}</span>
                                    <span id={`market-mode-${mode.key}`} className="text-muted-foreground block text-xs">{mode.sentence}</span>
                                </span>
                                <Switch
                                    checked={modes[mode.key]}
                                    onCheckedChange={() => toggleMode(mode.key)}
                                    disabled={!modesKnown || savingModes}
                                    aria-label={`${mode.label} mode`}
                                    aria-describedby={`market-mode-${mode.key}`}
                                />
                            </label>
                        ))}
                        <p className="text-muted-foreground text-xs">
                            Applies to everyone. Trade quotes use the adjusted figures; the price table keeps showing standard prices.
                        </p>
                        {modeChangedAt && (
                            <p className="text-muted-foreground text-xs">
                                Last changed{modeChangedBy ? ` by ${modeChangedBy}` : ""}, {when(modeChangedAt)}.
                            </p>
                        )}
                    </PopoverContent>
                </Popover>
            ) : (
                <p role="status" className="flex min-h-8 items-center gap-2 text-sm [&>svg]:size-4 [&>svg]:shrink-0">
                    {label}
                </p>
            )}
        </div>
    )
}
