import { expect, test } from "@playwright/test"
import { mockApi } from "./mock-api"

for (const width of [1440, 390]) {
    test(`with their new homes on at ${width}px: the Quote alone, and search opens the market mode button`, async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width, height: 844 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
        await mockApi(context)
        await context.route(/\/src\/config\/features\.ts/, async (route) => {
            const response = await route.fetch()
            const body = (await response.text()).replace("parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)", 'parsePreviewFeatures("v03,v04,v10,v15,v20")')
            await route.fulfill({ response, body })
        })
        const page = await context.newPage()

        // From another page, so Pricing has to arrive before the popup can open.
        await page.goto("/manage/modes")
        await expect(page.getByRole("heading", { name: "Market modes and percentages" })).toBeVisible({ timeout: 20_000 })
        await page.keyboard.press("Control+k")
        await page.getByRole("option", { name: "Change the market mode" }).click()
        await expect(page.getByRole("switch", { name: "Weekend mode" })).toBeVisible()
        await page.waitForTimeout(500)
        await expect(page.getByRole("switch", { name: "Weekend mode" })).toBeVisible()
        await page.keyboard.press("Escape")

        // And again while Pricing is already open.
        await page.keyboard.press("Control+k")
        await page.getByRole("option", { name: "Change the market mode" }).click()
        await page.waitForTimeout(500)
        await expect(page.getByRole("switch", { name: "Weekend mode" })).toBeVisible()
        await page.keyboard.press("Escape")

        if (width < 900) await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
        await expect(page.getByRole("tab", { name: "Quote" })).toBeVisible()
        await expect(page.getByRole("tab", { name: "Calculators" })).toHaveCount(0)
        await expect(page.getByRole("button", { name: "Settings", exact: true })).toHaveCount(0)
        await context.close()
    })
}
