import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useLocation, useNavigate } from "react-router-dom"
import { useMyPreferences } from "@/api/settings.api"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { useAssistantDock } from "@/contexts/docks-context"
import { usePricingTools } from "../../context/pricing-tools-context"
import { rememberSeen, seenHere } from "./seen"
import { placeBox, spotsFor, targetElement, type Spot } from "./spots"
import { TOUR_STEPS } from "./tour-steps"

/** How often the outline follows the screen (panels slide, rows arrive). */
const FOLLOW_MS = 150
/** How long a step waits for its first choice (a panel still opening) before it scrolls to what stands in for it. */
export const SETTLE_MS = 600
/** How long a step waits for something to point at before it is passed over. */
export const GIVE_UP_MS = 1500

const BOX_WIDTH = 320
const BUTTON = "min-h-[44px] cursor-pointer"

/**
 * "Show me around" on the Pricing screen (`preview.v19`): offered once to a person who has not seen it, and started
 * again from Help. It only outlines things: nothing is added to a quote and no price is touched.
 */
export function FirstDayTour({ ready }: { ready: boolean }) {
    const { user } = useAuth()
    const { prefs, loaded, save } = useMyPreferences()
    const location = useLocation()
    const navigate = useNavigate()
    const asked = Boolean((location.state as { startTour?: boolean } | null)?.startTour)
    const [step, setStep] = React.useState<number | null>(asked ? 0 : null)
    const [answered, setAnswered] = React.useState(false)
    const userId = user?.id ?? ""

    const markSeen = () => {
        setAnswered(true)
        rememberSeen(userId)
        if (!prefs.tourSeen) save({ tourSeen: true })
    }

    // Asked for from Help: taken off the history entry, so a reload does not start it again.
    React.useEffect(() => {
        if (asked) navigate(location.pathname + location.search, { replace: true, state: null })
    }, [asked, navigate, location.pathname, location.search])

    // Skipped on this browser while the account had not loaded or did not take it: save it now.
    React.useEffect(() => {
        if (loaded && !prefs.tourSeen && userId && seenHere(userId)) save({ tourSeen: true })
        // Once per load of the settings; `save` is a new function on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded, userId])

    const offer = ready && loaded && step === null && !asked && !answered && !prefs.tourSeen && !seenHere(userId)

    if (step !== null) {
        // Not before the rows are there, or their steps would be passed over.
        if (!ready) return null
        return (
            <TourRunner
                index={step}
                onIndex={setStep}
                onClose={() => {
                    markSeen()
                    setStep(null)
                }}
            />
        )
    }
    if (!offer) return null

    return (
        <div
            role="region"
            aria-label="Show me around"
            className="bg-popover text-popover-foreground fixed right-3 bottom-3 z-[60] flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-xl border p-4 shadow-lg"
        >
            <div className="flex flex-col gap-1">
                <p className="text-base font-semibold">New here?</p>
                <p className="text-muted-foreground text-sm">Five short steps show you how to make a quote on this screen.</p>
            </div>
            <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" className={BUTTON} onClick={markSeen}>
                    Skip
                </Button>
                <Button
                    type="button"
                    className={BUTTON}
                    onClick={() => {
                        markSeen()
                        setStep(0)
                    }}
                >
                    Show me around
                </Button>
            </div>
        </div>
    )
}

/** Opens the quote for the step that points into it, and puts the panel back as it was afterwards. */
function useQuoteShown(show: boolean) {
    const { open, activeTab, openTools, toggleOpen, setActiveTab } = usePricingTools()
    const assistant = useAssistantDock()
    const panel = React.useRef({ open, activeTab, toggleOpen, setActiveTab })
    React.useEffect(() => {
        panel.current = { open, activeTab, toggleOpen, setActiveTab }
    })

    React.useEffect(() => {
        // The assistant holds the panel's place: it is left alone, and the step points at the panel's button instead.
        if (!show || assistant.open) return
        const before = { open: panel.current.open, tab: panel.current.activeTab }
        setActiveTab("trade")
        openTools()
        return () => {
            panel.current.setActiveTab(before.tab)
            if (!before.open) panel.current.toggleOpen()
        }
    }, [show, assistant.open, setActiveTab, openTools])
}

function TourRunner({ index, onIndex, onClose }: { index: number; onIndex: (index: number) => void; onClose: () => void }) {
    const step = TOUR_STEPS[index]!
    // Kept with the step they belong to, so one step's outline is never drawn for the next.
    const [seen, setSeen] = React.useState<{ step: number; spots: Spot[] }>({ step: -1, spots: [] })
    const spots = seen.step === index ? seen.spots : []
    const [box, setBox] = React.useState<HTMLDivElement | null>(null)
    const direction = React.useRef<1 | -1>(1)
    const last = index === TOUR_STEPS.length - 1
    useQuoteShown(Boolean(step.showQuote))

    const go = (by: 1 | -1) => {
        direction.current = by
        const next = index + by
        if (next < 0) return
        if (next >= TOUR_STEPS.length) return onClose()
        onIndex(next)
    }
    const passOver = React.useRef(() => {})
    React.useEffect(() => {
        passOver.current = () => go(index === 0 ? 1 : direction.current)
    })

    React.useEffect(() => {
        const since = Date.now()
        let scrolled = false
        const follow = () => {
            if (!scrolled) {
                const wanted = step.targets[0]!
                const target =
                    targetElement(wanted.slice(0, 1)) ??
                    (Date.now() - since >= SETTLE_MS ? step.targets.map(targetElement).find((el) => el !== null) : null)
                if (target) {
                    scrolled = true
                    target.scrollIntoView?.({ block: "nearest", inline: "nearest" })
                }
            }
            const found = spotsFor(step)
            const next = { step: index, spots: found }
            setSeen((shown) => (JSON.stringify(shown) === JSON.stringify(next) ? shown : next))
            if (found.length === 0 && Date.now() - since >= GIVE_UP_MS) passOver.current()
        }
        follow()
        const timer = window.setInterval(follow, FOLLOW_MS)
        window.addEventListener("resize", follow)
        window.addEventListener("scroll", follow, true)
        return () => {
            window.clearInterval(timer)
            window.removeEventListener("resize", follow)
            window.removeEventListener("scroll", follow, true)
        }
    }, [step, index])

    const width = Math.min(BOX_WIDTH, window.innerWidth - 24)
    const place = placeBox(spots[0], { width, height: box?.offsetHeight ?? 200 })

    return (
        <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
            <DialogPrimitive.Portal>
                {/* Catches clicks, so nothing under the tour can be pressed by mistake. */}
                <DialogPrimitive.Overlay className="fixed inset-0 z-[60]" />
                {spots.map((spot, i) => (
                    <div
                        key={i}
                        aria-hidden
                        data-tour-outline
                        className="border-primary pointer-events-none fixed z-[60] rounded-lg border-[3px] shadow-[0_0_0_3px_var(--background)]"
                        style={{ top: spot.top - 3, left: spot.left - 3, width: spot.width + 6, height: spot.height + 6 }}
                    />
                ))}
                <DialogPrimitive.Content
                    ref={setBox}
                    className="bg-popover text-popover-foreground fixed z-[61] flex flex-col gap-3 rounded-xl border p-4 shadow-2xl outline-none"
                    style={{ ...place, width }}
                    onInteractOutside={(event) => event.preventDefault()}
                    // The page's own keys (arrows and Enter on the table rows) stay quiet while the tour is up.
                    onKeyDown={(event) => event.stopPropagation()}
                >
                    <div className="flex flex-col gap-1">
                        <p className="text-muted-foreground text-xs tabular-nums">
                            Step {index + 1} of {TOUR_STEPS.length}
                        </p>
                        <DialogPrimitive.Title className="text-base font-semibold">{step.title}</DialogPrimitive.Title>
                        <DialogPrimitive.Description className="text-muted-foreground text-sm">{step.text}</DialogPrimitive.Description>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="ghost" className={`${BUTTON} mr-auto`} onClick={onClose}>
                            Skip
                        </Button>
                        {index > 0 && (
                            <Button type="button" variant="outline" className={BUTTON} onClick={() => go(-1)}>
                                Back
                            </Button>
                        )}
                        <Button type="button" className={BUTTON} onClick={() => go(1)}>
                            {last ? "Done" : "Next"}
                        </Button>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    )
}
