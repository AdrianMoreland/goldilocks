import { expect, test, type BrowserContext, type Page } from "@playwright/test"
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

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }

/** Serves the switches module with `preview.v09` on, so these journeys need no second server. */
async function switchOnV09(context: BrowserContext) {
    let switched = false
    await context.route(/\/src\/config\/features\.ts/, async (route) => {
        const response = await route.fetch()
        const source = await response.text()
        const body = source.replace("parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)", 'parsePreviewFeatures("v09")')
        switched ||= body !== source
        await route.fulfill({ response, body })
    })
    return () => expect(switched).toBe(true)
}

/** Gold and silver in the table and the Trade tool, every price fixed. */
async function twoMetals(context: BrowserContext) {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context)
    const sent: { metalType: string; items: unknown }[] = []
    // Not part of these journeys. Left unanswered, so no error toast sits over the Undo or the bar.
    await context.route(/api\.invalid\/(notifications|knowledge\/documents|live-stock\/product-levels|market-data\/recalculate)/, () => {})
    const row = (id: number, sku: string, name: string, metalType: "GOLD" | "SILVER", weight: number, priceSell: number) => ({
        id, sku, name, weight, metalType, category: "BAR", stock: 5, isActive: true, description: "", spotPrice: 30,
        spreadBuy: 0.02, spreadSell: 0.2, vatRate: 0, marketValue: priceSell, priceSell, priceSellVatExcl: priceSell, priceBuy: priceSell - 100,
        updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    })
    await context.route("http://api.invalid/market-data", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fallback()
        const at = new Date().toISOString()
        const spot = (metalType: string, priceEur: number) => ({ id: metalType, metalType, priceEur, priceGbp: priceEur, previousClose: priceEur, change: 0, changePercent: 0, source: "test", timestamp: at, createdAt: at })
        const products = [row(1, "GOLD-1OZ-BAR", "1oz Gold Bar", "GOLD", 31.1035, 2070), row(11, "SILVER-1KG-BAR", "1kg Silver Bar", "SILVER", 1000, 1200)]
        await route.fulfill({
            headers: HEADERS,
            json: { spotPrices: [spot("GOLD", 2000), spot("SILVER", SILVER_SPOT)], historicSpot: [], products, snapshotAt: at, lastFetchAt: at, autoRefreshPaused: false, priceWarning: null, degradedMetals: [] },
        })
    })
    await context.route("http://api.invalid/trade/SILVER/bootstrap", (route) =>
        route.fulfill({ headers: HEADERS, json: { metalType: "SILVER", spot: SILVER_SPOT, minSpot: 10, maxSpot: 90, products: SILVER } }),
    )
    await context.route("http://api.invalid/trade/cart", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fallback()
        const body = route.request().postDataJSON()
        sent.push(body)
        if (body.metalType !== "SILVER") return route.fallback()
        const lines = body.items.map((item: { productId: number; quantity: number; percent: number }) => {
            const of = SILVER.find((p) => p.id === item.productId)!
            return { productId: of.id, product: of.name, sku: of.sku, weight: of.weight, quantity: item.quantity, percent: item.percent, unitPrice: 1200, lineTotal: 1200 * item.quantity }
        })
        const total = lines.reduce((sum: number, l: { lineTotal: number }) => sum + l.lineTotal, 0)
        await route.fulfill({ headers: HEADERS, json: { metalType: "SILVER", transactionType: body.transactionType, spot: body.customSpot, lines, totalWeight: 1000, averagePerGram: 1.2, totalPrice: total } })
    })
    /** The last thing asked for each metal. */
    return () => Object.fromEntries(sent.map((body) => [body.metalType, body.items]))
}

async function quoteFigures(page: Page) {
    await page.getByRole("button", { name: "Easy Copy" }).click()
    await page.getByRole("button", { name: /^Price and Buyback/ }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Silver")
    const total = await page.getByText("Total price to customer").locator("..").innerText()
    return { total, copied: await page.evaluate(() => navigator.clipboard.readText()) }
}

test("the Add to quote button builds the same quote as ticking did", async ({ browser }) => {
    const build = async (on: boolean) => {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
        const carts = await twoMetals(context)
        const checkSwitched = on ? await switchOnV09(context) : null
        const page = await context.newPage()
        await page.goto("/dashboard")
        const put = async (name: RegExp) => {
            const row = page.getByRole("row", { name })
            if (on) await row.getByRole("button", { name: /^Add to quote/ }).click()
            else await row.getByRole("checkbox", { name: "Select row" }).click()
        }
        await expect(page.getByRole("row", { name: /1oz Bar/ })).toBeVisible()
        await expect(page.getByRole("button", { name: /^Add to quote/ })).toHaveCount(on ? 1 : 0)
        await put(/1oz Bar/)
        await page.getByText("SILVER", { exact: true }).first().click()
        await put(/1kg/)
        await expect(page.getByText(/Silver at .*\/oz/)).toBeVisible()
        await expect.poll(() => Object.keys(carts()).sort()).toEqual(["GOLD", "SILVER"])
        checkSwitched?.()
        const result = { carts: carts(), ...(await quoteFigures(page)) }
        await context.close()
        return result
    }
    expect(await build(true)).toEqual(await build(false))
})

test("Add to quote: add, add another, change a quantity, remove and undo", async ({ context }) => {
    await twoMetals(context)
    const checkSwitched = await switchOnV09(context)
    const page = await context.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/dashboard")
    await page.getByRole("tab", { name: "Trade" }).click()
    checkSwitched()

    // The list starts empty, and a tick is only for copying.
    const goldLine = page.getByRole("button", { name: "Gold product" })
    const gold = page.getByRole("row", { name: /1oz Bar/ })
    await expect(gold).toBeVisible()
    await gold.getByRole("checkbox", { name: "Select row" }).click()
    await expect(gold.getByRole("button", { name: /^Add to quote/ })).toBeVisible()
    await expect(goldLine).toHaveCount(0)

    await gold.getByRole("button", { name: /^Add to quote/ }).click()
    await expect(goldLine).toHaveText("1oz Gold Bar")
    const goldQuantity = page.getByRole("textbox", { name: "Quantity of 1oz Gold Bar" }).or(page.getByRole("spinbutton", { name: "Quantity of 1oz Gold Bar" }))
    await expect(goldQuantity).toHaveValue("1")
    await gold.getByRole("button", { name: /^Add another/ }).click()
    await expect(goldQuantity).toHaveValue("2")
    await page.getByRole("button", { name: "Undo" }).first().click()
    await expect(goldQuantity).toHaveValue("1")

    await page.getByText("SILVER", { exact: true }).first().click()
    const silver = page.getByRole("row", { name: /1kg/ })
    await silver.getByRole("button", { name: /^Add to quote/ }).click()
    await expect(page.getByRole("button", { name: "Silver product" })).toHaveText("1kg Silver Bar")
    await expect(silver.getByRole("button", { name: /^Add another/ })).toBeVisible()

    await goldQuantity.fill("3")
    await goldQuantity.blur()
    await expect(page.getByText("3 × 1oz Gold Bar")).toBeVisible()

    // Removing a line puts its row back to "Add to quote" and leaves the tick alone.
    await page.getByRole("button", { name: "Remove item" }).first().click()
    await expect(goldLine).toHaveCount(0)
    // Undo brings the same line back, with its quantity, in its old place.
    await page.locator("[data-sonner-toast]", { hasText: "Removed 1oz Gold Bar" }).first().getByRole("button", { name: "Undo" }).press("Enter")
    await expect(goldQuantity).toHaveValue("3")
    await expect(page.getByRole("button", { name: "Remove item" })).toHaveCount(2)
    await page.getByRole("button", { name: "Remove item" }).first().click()
    await expect(goldLine).toHaveCount(0)
    await page.getByText("GOLD", { exact: true }).first().click()
    await expect(gold.getByRole("button", { name: /^Add to quote/ })).toBeVisible()
    await expect(gold.getByRole("checkbox", { name: "Select row" })).toBeChecked()

    // Undo takes back the line its press changed, even after the line's product is switched.
    await gold.getByRole("button", { name: /^Add to quote/ }).click()
    await gold.getByRole("button", { name: /^Add another/ }).click()
    await expect(goldQuantity).toHaveValue("2")
    await goldLine.click()
    await page.getByRole("menuitem", { name: "Krugerrand" }).hover()
    await page.getByRole("menuitem", { name: /1oz (Gold )?Krugerrand/ }).click()
    await page.locator("[data-sonner-toast]", { hasText: "Added another 1oz Gold Bar" }).first().getByRole("button", { name: "Undo" }).press("Enter")
    await expect(page.getByLabel(/^Quantity of .*Krugerrand/)).toHaveValue("1")
})

test("Add to quote on a phone: a + on each row and a bar that counts the quote", async ({ context }) => {
    await twoMetals(context)
    const checkSwitched = await switchOnV09(context)
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/dashboard")
    const add = page.getByRole("button", { name: /^Add to quote: 1oz/ })
    await expect(add).toBeVisible()
    checkSwitched()
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await add.click()
    const bar = page.getByRole("region", { name: "Quote" })
    await expect(bar).toContainText("1 item in quote")
    await page.getByRole("button", { name: /^Add another: 1oz/ }).click()
    await expect(bar).toContainText("2 items in quote")
    const undo = page.getByRole("button", { name: "Undo" }).first()
    const size = (await undo.boundingBox())!
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44)
    await undo.click()
    await expect(bar).toContainText("1 item in quote")
    // By keyboard: the app's own "Prices as of" toast can be lying over the bar for a few seconds.
    await bar.getByRole("button", { name: "Open quote" }).press("Enter")
    await expect(page.getByRole("button", { name: "Gold product" })).toHaveText("1oz Gold Bar")
})
