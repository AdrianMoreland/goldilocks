import { Fragment, useState } from "react"
import { DEFAULT_ADJUSTMENTS, UpdateMarketAdjustmentsRequestSchema } from "@goldilocks/shared-types"
import { Link } from "react-router-dom"
import { ArrowUpRight } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { usePricingSettings, type MetalGroup, type GroupAdjustment, type MarketMode } from "../../context/pricing-settings-context"
import { tabThemeStyle } from "./tab-theme"
import { SectionLabel } from "./tab-widgets"
import { useAuth } from "@/contexts/auth-context"
import { AdminActions } from "@/app/admin/components/admin-actions"
import { NumberInput } from "@/components/number-input"
import { preview } from "@/config/features"
import { NotebookPlaceSetting } from "@/app/notebook/place-setting"

const MODE_INFO: { key: MarketMode; label: string; description: string }[] = [
    { key: "weekend", label: "Weekend", description: "Wider spread for closed markets" },
    { key: "volatile", label: "Volatile", description: "Tight adjustment for fast-moving prices" },
    { key: "shortage", label: "Metal Shortage", description: "Higher price premium / buyback closer to spot" },
]

const GROUPS: MetalGroup[] = ["GOLD", "SILVER", "PGM"]

type Draft = Partial<Record<MetalGroup, Partial<GroupAdjustment>>>

const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

// Which GroupAdjustment fields each mode's Buyback/Price inputs read/write, plus
// the labels for that pair — shortage's are worded differently (a reduction/
// increase rather than a flat spread) since that's what the field means.
const MODE_FIELDS: Record<MarketMode, { buyKey: keyof GroupAdjustment; sellKey: keyof GroupAdjustment; buyLabel: string; sellLabel: string }> = {
    weekend: { buyKey: "wkdBuy", sellKey: "wkdSell", buyLabel: "Buyback", sellLabel: "Price" },
    volatile: { buyKey: "volBuy", sellKey: "volSell", buyLabel: "Buyback", sellLabel: "Price" },
    shortage: { buyKey: "shortageBuyReduction", sellKey: "shortageSellIncrease", buyLabel: "Buyback discount cut", sellLabel: "Price premium rise" },
}

/**
 * Settings tab — ported from the pricing workbook's SETTINGS sheet ("Merrion
 * Gold — Pricing Control Centre"). Toggling a mode here adjusts the Trade
 * tab's default premium/discount by the configured percentage for the
 * product's metal group (GOLD / SILVER / PGM = platinum+palladium) — modes
 * stack additively, same as the sheet.
 */
/**
 * `adminBlock` is off where the admin buttons have a place of their own (Manage), and `personal` where only company
 * settings belong.
 */
export function SettingsTab({ adminBlock = true, personal = true }: { adminBlock?: boolean; personal?: boolean }) {
    const { modes, canChangeModes, modeChangedBy, modeChangedAt, toggleMode, activeStatusLabel, ...shared } = usePricingSettings()
    const { isAdmin } = useAuth()
    // Only what has been typed and not saved yet. Nothing here prices anything: quotes keep using the saved figures
    // until Save, so a half-typed number never reaches a customer.
    const [draft, setDraft] = useState<Draft>({})
    const shown = (group: MetalGroup, field: keyof GroupAdjustment) => draft[group]?.[field] ?? shared.adjustments[group][field]
    const edit = (group: MetalGroup, field: keyof GroupAdjustment, value: number) => {
        // Six decimals is what the server keeps; this also drops the float noise of dividing by 100.
        const next = Math.round(value * 1e6) / 1e6
        setDraft((prev) => {
            const fields = { ...prev[group], [field]: next }
            // Typed back to the saved figure: nothing to save, and the field follows the server again.
            if (next === shared.adjustments[group][field]) delete fields[field]
            return { ...prev, [group]: fields }
        })
    }
    const dirty = GROUPS.some((group) =>
        Object.entries(draft[group] ?? {}).some(([field, value]) => value !== shared.adjustments[group][field as keyof GroupAdjustment]),
    )
    const valid = UpdateMarketAdjustmentsRequestSchema.safeParse(draft).success
    const canEdit = isAdmin && shared.adjustmentsReady && !shared.adjustmentsUnavailable

    return (
        <div className="flex flex-col gap-4 px-4 text-sm" style={tabThemeStyle("settings")}>
            {/* The server enforces admin on every one of these calls; this only keeps the buttons out of non-admins' way. */}
            {isAdmin && adminBlock && (
                <>
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                            <SectionLabel>ADMIN</SectionLabel>
                            <Link
                                to="/admin"
                                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-0.5 rounded text-xs font-medium outline-none focus-visible:ring-[3px]"
                            >
                                Open admin console <ArrowUpRight className="size-3.5" />
                            </Link>
                        </div>
                        <AdminActions compact />
                        <p className="text-muted-foreground text-xs">
                            Edit, deactivate or delete a product from the &quot;⋯&quot; menu on its row in the table.
                        </p>
                    </div>

                    <Separator />
                </>
            )}

            {preview.v13 && personal && <NotebookPlaceSetting />}

            <div>
                <SectionLabel>ACTIVE STATUS</SectionLabel>
                <Badge
                    variant={activeStatusLabel === "STANDARD" ? "secondary" : "default"}
                    className="mt-1.5"
                    style={activeStatusLabel !== "STANDARD" ? { background: "var(--tab-accent)", color: "var(--tab-accent-on)" } : undefined}
                >
                    {activeStatusLabel}
                </Badge>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
                <SectionLabel>ACTIVE MODES</SectionLabel>
                {MODE_INFO.map((mode) => (
                    <div
                        key={mode.key}
                        className="flex items-center justify-between gap-2 rounded-2xl border p-3"
                        style={modes[mode.key] ? { background: "var(--tab-accent-soft)", borderColor: "var(--tab-accent)" } : undefined}
                    >
                        <div>
                            <div className="font-medium">{mode.label}</div>
                            <div className="text-muted-foreground text-xs">{mode.description}</div>
                        </div>
                        <Switch
                            checked={modes[mode.key]}
                            onCheckedChange={() => toggleMode(mode.key)}
                            disabled={!canChangeModes}
                            className="cursor-pointer data-[state=checked]:bg-[var(--tab-accent)]"
                            aria-label={`Toggle ${mode.label} mode`}
                        />
                    </div>
                ))}
                <p className="text-muted-foreground text-xs">
                    Modes stack - e.g. Weekend + Metal Shortage applies both adjustments together.
                    {" "}The mode is company-wide{canChangeModes ? "" : " and only a manager or admin can change it"}
                    {modeChangedBy && modeChangedAt ? ` (last set by ${modeChangedBy}, ${when(modeChangedAt)}).` : "."}
                </p>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <SectionLabel>ADJUSTMENT PARAMETERS</SectionLabel>
                    {isAdmin && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 cursor-pointer px-2 text-xs max-sm:min-h-[44px]"
                            disabled={!canEdit}
                            onClick={() => setDraft(structuredClone(DEFAULT_ADJUSTMENTS))}
                        >
                            Reset to defaults
                        </Button>
                    )}
                </div>
                <p className="text-muted-foreground text-xs">
                    The same for everyone{isAdmin ? "" : " and only an admin can change them"}
                    {shared.adjustmentsChangedBy && shared.adjustmentsChangedAt
                        ? ` (last changed by ${shared.adjustmentsChangedBy}, ${when(shared.adjustmentsChangedAt)}).`
                        : "."}
                </p>
                {shared.adjustmentsUnavailable && (
                    <p role="alert" className="text-destructive text-xs">
                        Could not load the shared percentages, so the standard ones are shown and used.
                    </p>
                )}

                {MODE_INFO.map((mode) => {
                    const fields = MODE_FIELDS[mode.key]
                    return (
                        <div key={mode.key} className="flex flex-col gap-2.5 rounded-2xl border p-3.5">
                            <div className="font-medium">{mode.label}</div>

                            {/* One row per metal, Buyback/Price as shared column headers above all three rows. */}
                            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 gap-y-2">
                                <div />
                                <div className="text-muted-foreground text-center text-[11px] font-semibold">{fields.buyLabel}</div>
                                <div className="text-muted-foreground text-center text-[11px] font-semibold">{fields.sellLabel}</div>

                                {GROUPS.map((group) => (
                                    <Fragment key={group}>
                                        <div className="text-sm font-medium">{group}</div>
                                        <PercentField
                                            label={`${group} ${mode.label} ${fields.buyLabel}`}
                                            value={shown(group, fields.buyKey)}
                                            readOnly={!canEdit}
                                            onChange={(v) => edit(group, fields.buyKey, v)}
                                        />
                                        <PercentField
                                            label={`${group} ${mode.label} ${fields.sellLabel}`}
                                            value={shown(group, fields.sellKey)}
                                            readOnly={!canEdit}
                                            onChange={(v) => edit(group, fields.sellKey, v)}
                                        />
                                    </Fragment>
                                ))}
                            </div>
                        </div>
                    )
                })}

                {isAdmin && dirty && (
                    <div className="bg-background sticky bottom-0 flex flex-col gap-2 border-t py-2">
                        {!valid && (
                            <p role="alert" className="text-destructive text-xs">Enter a percentage from 0 to 100 in every field.</p>
                        )}
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                className="flex-1 cursor-pointer max-sm:min-h-[44px]"
                                disabled={!valid || !canEdit || shared.savingAdjustments}
                                onClick={() => shared.saveAdjustments(draft, () => setDraft({}))}
                            >
                                Save for everyone
                            </Button>
                            <Button type="button" variant="outline" className="cursor-pointer max-sm:min-h-[44px]" onClick={() => setDraft({})}>
                                Discard
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

function PercentField({
    label,
    value,
    readOnly,
    onChange,
}: {
    label: string
    value: number
    readOnly: boolean
    onChange: (value: number) => void
}) {
    return (
        <div className="relative">
            <NumberInput
                aria-label={label}
                step="0.01"
                min={0}
                max={100}
                scale={100}
                // An emptied field is not 0%: it holds Save back until a figure is typed.
                emptyValue={Number.NaN}
                value={value}
                readOnly={readOnly}
                onValueChange={onChange}
                className="h-8 pr-6 text-sm read-only:bg-muted read-only:text-muted-foreground max-sm:min-h-[44px]"
            />
            <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs">%</span>
        </div>
    )
}
