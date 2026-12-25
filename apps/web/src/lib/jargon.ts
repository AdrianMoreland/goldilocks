import { CARD_FEE_PERCENT, KB_TERMS, kbArticlePath, type KbTerm } from "@goldilocks/shared-types"

/**
 * The words the desk uses, each in one sentence with one example. All the wording of the "?" help is here. Figures and
 * rules come from the approved procedures (docs/sops); a test checks that every link still points at a real one.
 */
type Target = KbTerm["target"]

/** The same link the procedure pages use for that word. */
const linkOf = (id: string): Target | undefined => KB_TERMS.find((term) => term.id === id)?.target

export const JARGON = {
    Spot: {
        meaning: "The live market price of the metal itself, in euro per troy ounce, before any premium or discount.",
        example: "One troy ounce is 31.1035 grams, so spot is turned into a figure per gram before a product is priced.",
        target: linkOf("spot-price"),
    },
    Premium: {
        meaning: "The percentage added to the spot value of a product to make its Price.",
        example: "Bars carry a lower premium than coins.",
        target: linkOf("sell-price"),
    },
    Discount: {
        meaning: "The percentage taken off the spot value of a product to make its Buyback.",
        example: "Each product has its own discount, so two products of the same weight can have different Buyback figures.",
        target: linkOf("buy-price"),
    },
    Price: {
        meaning: `What the customer pays us: spot value plus the premium, with VAT where it applies. Card or cash adds a ${CARD_FEE_PERCENT}% fee.`,
        example: "Silver is sold with 23% VAT, except bonded silver while it stays in the warehouse; investment gold is VAT-exempt.",
        target: linkOf("sell-price"),
    },
    Buyback: {
        meaning: "What we pay the customer: spot value less the product's discount.",
        example: "A customer who sells us a coin is paid by bank transfer, not cash.",
        target: linkOf("buyback"),
    },
    Spread: {
        meaning: "The gap between the Price and the Buyback of the same product.",
        example: "Always mention it to a customer who may sell within a year.",
        target: { slug: "customer-market-questions", anchor: "rules" },
    },
    Melt: {
        meaning: "The calculation for a damaged (scrap) coin or bar, from its tested purity and weight.",
        example: "Test the item, work it out with the Melt calculator, and get a manager's approval before you agree a price.",
        target: linkOf("scrap"),
    },
    Bonded: {
        meaning: "Silver held in a bonded warehouse, free of VAT for as long as it stays there.",
        example: "If the customer takes delivery, 23% VAT is due on the value of the silver at that time.",
        target: linkOf("bonded-silver"),
    },
    "Market mode": {
        meaning: "A company-wide setting (Weekend, Volatile or Metal Shortage), switched on by a manager or admin, that adjusts quoted premiums and discounts.",
        example: "While a mode is on, a strip at the top of Pricing names it: Trade quotes use the adjusted figures and the price grid shows standard prices.",
        target: undefined,
    },
    Freeze: {
        meaning: "Holds a spot price still, so live updates stop moving your quote.",
        example: "Type your own spot in a tool and that tool keeps it until you press Reset or the page reloads.",
        target: undefined,
    },
} satisfies Record<string, { meaning: string; example: string; target: Target | undefined }>

export type JargonWord = keyof typeof JARGON

export const JARGON_WORDS = Object.keys(JARGON) as JargonWord[]

export const jargonPath = (target: Target) => kbArticlePath(target.slug, target.anchor)
