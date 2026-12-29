import { pageName } from "@/config/page-names"

/**
 * The first-day tour (`preview.v19`). Each step points at elements of the Pricing screen by a fixed `data-tour` marker,
 * so a screen may be restyled or moved without breaking it, as long as the marker goes along.
 */
export interface TourStep {
    title: string
    text: string
    /**
     * What to outline. Each entry is a list of markers in order of preference: the first one on screen is taken. Every
     * entry that finds something is outlined, and a step with nothing on screen is passed over.
     */
    targets: readonly (readonly TourMarker[])[]
    /** The step needs the quote open, so the tools panel is shown while it is on. */
    showQuote?: boolean
}

export const TOUR_MARKERS = ["find", "prices", "add", "products", "total", "tools-toggle", "tools", "help", "menu"] as const
export type TourMarker = (typeof TOUR_MARKERS)[number]

export const TOUR_STEPS: readonly TourStep[] = [
    { title: "Find a product", text: "Type a name or SKU here to narrow the list.", targets: [["find"]] },
    {
        title: "The two prices",
        text: "Price is what the customer pays us. Buyback is what we pay them.",
        targets: [["prices"]],
    },
    {
        title: "Add to a quote",
        text: "Pick a product here to put it in a quote. On a narrow screen you may need to tap the product first.",
        targets: [["add", "products"]],
    },
    {
        title: "Total and send",
        text: "The quote adds everything up, and you send it to the customer from here.",
        targets: [["total", "tools-toggle"]],
        showQuote: true,
    },
    {
        title: "Tools and Help",
        // Read while it is shown: the menu calls this page "SOP" with `preview.v14` off.
        get text() {
            return `The tools are at the top of the page. ${pageName("SOP")} is in the menu, and it can show you around again.`
        },
        targets: [["tools", "tools-toggle"], ["help", "menu"]],
    },
]

/** Where the Help page sends a person who asks to be shown around: the Pricing screen with this in the route state. */
export const START_TOUR_STATE = { startTour: true } as const
