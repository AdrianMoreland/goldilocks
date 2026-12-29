import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { mockApi } from "./mock-api"

/** Serves the switches module with these cards on, so the journeys need no second server. */
async function switchOn(context: BrowserContext, cards: string) {
    let switched = false
    await context.route(/\/src\/config\/features\.ts/, async (route) => {
        const response = await route.fetch()
        const source = await response.text()
        const body = source.replace("parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)", `parsePreviewFeatures("${cards}")`)
        switched ||= body !== source
        await route.fulfill({ response, body })
    })
    return () => expect(switched).toBe(true)
}

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())
const total = (page: Page) => page.getByText(/^Total (price|buyback) to customer/).locator("..").locator("span").last()

/** Two products, then every figure and every copied text on both sides. */
async function quoteTwo(browser: import("@playwright/test").Browser, cards: string, width: number) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context)
    const checkSwitched = await switchOn(context, cards)
    const page = await context.newPage()
    // One fixed time, so two runs write the same words.
    await page.clock.setFixedTime(new Date("2026-03-02T10:15:00"))
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    checkSwitched()

    const on = cards.includes("v10")
    if (width < 900) await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
    // With v10 the panel opens on the quote, so there is nothing to choose first.
    if (!on) await page.getByRole("tab", { name: "Trade" }).click()
    else await expect(page.getByRole("tab", { name: "Quote" })).toHaveAttribute("aria-selected", "true")

    await expect(page.getByRole("button", { name: "Gold product" })).toHaveText("1oz Gold Bar")
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("button", { name: "Gold product" }).nth(1).click()
    await page.getByRole("menuitem", { name: "Krugerrand" }).hover()
    await page.getByRole("menuitem", { name: /1oz (Gold )?Krugerrand/ }).click()
    await expect(page.getByText(/1 × .*Krugerrand/)).toBeVisible()

    const figures: string[] = []
    const copies: string[] = []
    for (const side of ["Price", "Buyback"] as const) {
        if (side === "Buyback") await page.getByRole("button", { name: "Quoting Price - switch to Buyback" }).click()
        const percent = side === "Price" ? 3.5 : 2
        await expect(total(page)).toHaveText(side === "Price" ? "€4,140" : "€3,920")
        figures.push(await total(page).innerText())

        await page.getByRole("button", { name: "Send to customer" }).click()
        const window = page.getByRole("dialog", { name: "Send to customer" })
        await window.getByRole("button", { name: "WhatsApp" }).click()
        if (side === "Price") await window.getByRole("button", { name: "In stock", exact: true }).click()
        await window.getByRole("button", { name: "Copy message" }).click()
        await expect.poll(() => clipboard(page)).toContain("Krugerrand")
        copies.push(await clipboard(page))

        if (on) {
            await page.getByRole("button", { name: "Adjust" }).click()
            // The side's own percentages are there, also after the flip.
            const field = page.getByLabel(new RegExp(`^${side === "Price" ? "Premium" : "Discount"} % for 1oz Gold Bar`))
            await expect(field).toHaveValue(new RegExp(`^${percent}(\\.0+)?$`))
            await page.getByRole("button", { name: "Adjust" }).click()
        }
    }
    await context.close()
    return { figures, copies }
}

for (const width of [1440, 390]) {
    test(`Quote panel at ${width}px: the same totals and copied text as the Trade tool`, async ({ browser }) => {
        const before = await quoteTwo(browser, "v11", width)
        expect(await quoteTwo(browser, "v10,v11", width)).toEqual(before)
        // The same again with the Calculators tab and the cog gone.
        expect(await quoteTwo(browser, "v03,v04,v10,v11,v15", width)).toEqual(before)
    })
}

test("Quote panel on a phone: thumb-sized controls and one main button, with v11 off", async ({ context }) => {
    await mockApi(context)
    const checkSwitched = await switchOn(context, "v10")
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    checkSwitched()
    await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
    const names = ["Add item", "Adjust", "Message customer", "Easy Copy", "Send to notebook", "Remove item", "Settings", "Gold product"]
    for (const name of names) {
        const button = page.getByRole("button", { name, exact: true })
        await button.scrollIntoViewIfNeeded()
        expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(43.9)
    }
})

test("Quote panel: t, q and p still work", async ({ context }) => {
    await mockApi(context)
    const checkSwitched = await switchOn(context, "v10")
    const page = await context.newPage()
    await page.setViewportSize({ width: 1440, height: 844 })
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    checkSwitched()
    const quantity = page.getByLabel(/^Quantity of 1oz Gold Bar/)
    await expect(quantity).toBeVisible()
    await page.keyboard.press("t")
    await expect(quantity).not.toBeInViewport()
    await page.keyboard.press("q")
    await expect(quantity).toBeFocused()
    await quantity.blur()
    await page.keyboard.press("p")
    await expect(page.getByText("Total buyback to customer")).toBeVisible()
})
