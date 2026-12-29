import { expect, test, type Browser } from "@playwright/test"
import { mockApi } from "./mock-api"

/** The Product tab (switch v10 off) and the row detail that replaces it (on) show the same figures for fixed prices. */

const FIGURES = [
    "€2,070", "€1,960", "3.50%", "2.00%", "€2,000", "GOLD-1OZ-BAR", "31.10 g", "5.61%", "€110", "€66.55", "€63.02", "0.00%", "€0",
]

async function textOf(browser: Browser, cards: string, width: number, fee: boolean) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
    await mockApi(context)
    let switched = false
    await context.route(/\/src\/config\/features\.ts/, async (route) => {
        const response = await route.fetch()
        const source = await response.text()
        const body = source.replace("parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)", `parsePreviewFeatures("${cards}")`)
        switched ||= body !== source
        await route.fulfill({ response, body })
    })
    const page = await context.newPage()
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    expect(switched).toBe(true)
    if (fee) await page.getByRole("button", { name: /\+2%/ }).click()

    const name = width < 640 ? page.getByRole("button", { name: /^1oz Bar/ }) : page.getByRole("button", { name: "1oz Bar", exact: true })
    let text: string
    if (cards.includes("v10")) {
        await name.click()
        const open = width < 640 ? page.locator("[data-product-list] li").filter({ has: name }) : page.locator("[data-row-detail]")
        await expect(open).toContainText("GOLD-1OZ-BAR")
        await expect(page.getByRole("tab", { name: "Product", exact: true })).toHaveCount(0)
        text = await open.innerText()
    } else {
        // On a phone the name only opens the row, so the tab is reached through the panel.
        if (width < 640) await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
        else await name.click()
        if (width < 640) await page.getByRole("tab", { name: "Product", exact: true }).click()
        const tab = page.getByRole("tabpanel").filter({ has: page.getByRole("combobox", { name: "Choose a product" }) })
        await tab.getByRole("button", { name: /Margin & VAT/ }).click()
        text = await tab.innerText()
    }
    await context.close()
    return text
}

for (const width of [1440, 390]) {
    for (const fee of [false, true]) {
        test(`Product tab facts at ${width}px${fee ? " with the card fee" : ""}: the same figures in the row detail`, async ({ browser }) => {
            const before = await textOf(browser, "v11", width, fee)
            const after = await textOf(browser, "v10,v11", width, fee)
            // Price with the fee, and what follows from it, differ from FIGURES: compare what the tab showed.
            const shown = before.match(/€[\d,]+(\.\d+)?|\d+(\.\d+)?%|\d+\.\d\d g/g)!
            for (const figure of shown) expect(after, figure).toContain(figure)
            if (!fee) for (const figure of FIGURES) expect(after, figure).toContain(figure)
        })
    }
}
