import { expect, test } from "@playwright/test"
import { mockApi } from "./mock-api"

const SILVER_SPOT = 30
const silver = (id: number, sku: string, name: string, weight: number) => ({
    id, sku, name, weight, metalType: "SILVER" as const, premiumPct: 20, discountPct: 2,
})
const SILVER = [silver(11, "SILVER-1KG-BAR", "1kg Silver Bar", 1000), silver(12, "SILVER-1OZ-BRITANNIA", "1oz Britannia", 31.1035)]

test("keeps one list across metals and copies all of it", async ({ context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context)
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }
    // Registered after the shared mock, so these answer first.
    await context.route("http://api.invalid/trade/SILVER/bootstrap", (route) =>
        route.fulfill({ headers, json: { metalType: "SILVER", spot: SILVER_SPOT, minSpot: 10, maxSpot: 90, products: SILVER } }),
    )
    await context.route("http://api.invalid/trade/cart", async (route) => {
        if (route.request().method() === "OPTIONS" || route.request().postDataJSON().metalType !== "SILVER") return route.fallback()
        const sent = route.request().postDataJSON()
        const lines = sent.items.map((item: { productId: number; quantity: number; percent: number }) => {
            const of = SILVER.find((p) => p.id === item.productId)!
            return { productId: of.id, product: of.name, sku: of.sku, weight: of.weight, quantity: item.quantity, percent: item.percent, unitPrice: 1200, lineTotal: 1200 * item.quantity }
        })
        await route.fulfill({
            headers,
            json: { metalType: "SILVER", transactionType: sent.transactionType, spot: sent.customSpot, lines, totalWeight: 1000, averagePerGram: 1.2, totalPrice: 1200 },
        })
    })
    await context.route("http://api.invalid/market-data", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fallback()
        const at = new Date().toISOString()
        const spot = (metalType: string, priceEur: number) => ({ id: metalType, metalType, priceEur, priceGbp: priceEur, previousClose: priceEur, change: 0, changePercent: 0, source: "test", timestamp: at, createdAt: at })
        await route.fulfill({
            headers,
            json: { spotPrices: [spot("GOLD", 2000), spot("SILVER", SILVER_SPOT)], historicSpot: [], products: [], snapshotAt: at, lastFetchAt: at, autoRefreshPaused: false, priceWarning: null, degradedMetals: [] },
        })
    })

    const page = await context.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/dashboard")
    await page.getByRole("tab", { name: "Trade" }).click()
    const goldLine = page.getByRole("button", { name: "Gold product" })
    await expect(goldLine).toHaveText("1oz Gold Bar")

    // Another metal card: the gold line stays and one unfilled silver line appears.
    await page.getByText("SILVER", { exact: true }).first().click()
    const silverLine = page.getByRole("button", { name: "Silver product" })
    await expect(silverLine).toHaveText("Select a product")
    await expect(goldLine).toHaveText("1oz Gold Bar")

    // Its menu lists silver only: bars on top, coins under their family.
    await silverLine.click()
    await expect(page.getByRole("menuitem", { name: "1kg Silver Bar" })).toBeVisible()
    await expect(page.getByRole("menuitem", { name: "1oz Gold Bar" })).toHaveCount(0)
    await page.getByRole("menuitem", { name: "Britannia" }).hover()
    await page.screenshot({ path: "test-results/trade-menu.png" })
    await page.getByRole("menuitem", { name: "1oz Silver Britannia" }).click()
    await expect(silverLine).toHaveText("1oz Silver Britannia")

    // The gold line still offers gold.
    await goldLine.click()
    await expect(page.getByRole("menuitem", { name: "Krugerrand" })).toBeVisible()
    await page.keyboard.press("Escape")

    await page.getByRole("button", { name: "Add item" }).click()
    await expect(silverLine).toHaveCount(2)
    await expect(silverLine.nth(1)).toHaveText("1kg Silver Bar")
    await expect(page.getByText(/Silver at .*\/oz/)).toBeVisible()
    await page.screenshot({ path: "test-results/trade-list.png" })

    await page.getByRole("button", { name: "Easy Copy" }).click()
    await expect(page.getByRole("button", { name: /Trade sheet: Gold/ })).toBeVisible()
    await page.getByRole("button", { name: /Trade sheet: Silver/ }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Britannia")
    expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain("Gold")

    await page.getByRole("button", { name: "Message customer" }).click()
    await page.getByRole("button", { name: /WhatsApp Short message/ }).click()
    await page.getByRole("button", { name: /^In stock/ }).click()
    await page.getByRole("button", { name: /Price only/ }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("current spot prices of gold")
    const message = await page.evaluate(() => navigator.clipboard.readText())
    expect(message).toContain("Gold")
    expect(message).toContain("Britannia")

    // Back on gold: nothing is lost.
    await page.getByText("GOLD", { exact: true }).first().click()
    await expect(silverLine).toHaveCount(2)
    await expect(page.getByRole("button", { name: "Gold product" }).first()).toHaveText("1oz Gold Bar")
})
