import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test"
import { mockApi } from "./mock-api"

/** Scrap as a line of a Buyback quote (switch v05). The melt value is the mock's: the app works none out. */

const MELT_VALUE = 460.55

async function open(browser: Browser, cards: string, width: number, theme: "light" | "dark" = "light") {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context, { notes: [], theme })
    await mockMelt(context)
    let switched = false
    await context.route(/\/src\/config\/features\.ts/, async (route) => {
        const response = await route.fetch()
        const source = await response.text()
        const body = source.replace("parsePreviewFeatures(import.meta.env.VITE_PREVIEW_FEATURES)", `parsePreviewFeatures("${cards}")`)
        switched ||= body !== source
        await route.fulfill({ response, body })
    })
    const page = await context.newPage()
    await page.clock.setFixedTime(new Date("2026-03-02T10:15:00"))
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    expect(switched).toBe(true)
    if (width < 900) await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
    if (!cards.includes("v10")) await page.getByRole("tab", { name: "Trade" }).click()
    // v09 starts the quote empty.
    if (cards.includes("v09")) await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("button", { name: "Quoting Price - switch to Buyback" }).click()
    await page.getByLabel(/^Quantity of 1oz Gold Bar/).fill("2")
    await expect(total(page)).toHaveText("€3,920")
    return { context, page }
}

async function mockMelt(context: BrowserContext) {
    await context.route("http://api.invalid/trade/melt", async (route) => {
        const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers })
        const sent = route.request().postDataJSON() as { category: string; weight: number; customSpot?: number }
        const spot = sent.customSpot ?? 2000
        await route.fulfill({
            headers,
            json: { category: sent.category, metal: "GOLD", spot, spotPerGram: spot / 31.1035, meltFactor: 0.78776, purity: 0.916, weight: sent.weight, meltValue: MELT_VALUE },
        })
    })
}

const total = (page: Page) => page.getByText(/^Total (price|buyback) to customer/).locator("..").locator("span").last()
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

/** The message and the trade sheet rows, as copied. */
async function copies(page: Page, cards: string) {
    await page.evaluate(() => navigator.clipboard.writeText(""))
    if (cards.includes("v11")) {
        await page.getByRole("button", { name: "Send to customer" }).click()
        const window = page.getByRole("dialog", { name: "Send to customer" })
        await window.getByRole("button", { name: "WhatsApp" }).click()
        await window.getByRole("button", { name: "Copy message" }).click()
    } else {
        await page.getByRole("button", { name: "Message customer" }).click()
        await page.getByRole("button", { name: /^WhatsApp Short message/ }).click()
        await page.getByRole("button", { name: /^Buyback only/ }).click()
    }
    await expect.poll(() => clipboard(page)).toContain("1oz Gold Bar")
    const message = await clipboard(page)
    if (cards.includes("v11")) {
        await page.getByRole("button", { name: "Send to customer" }).click()
        await page.getByRole("button", { name: "More ways to copy" }).click()
    } else await page.getByRole("button", { name: "Easy Copy" }).click()
    await page.getByRole("button", { name: /^Trade sheet/ }).click()
    await expect.poll(() => clipboard(page)).toContain("\t")
    return { message, rows: await clipboard(page) }
}

async function addScrap(page: Page) {
    await page.getByRole("button", { name: "Add scrap or melt" }).click()
    await page.getByLabel("Weight in grams of scrap line 1").fill("10")
    await page.getByRole("combobox", { name: "Category of scrap line 1" }).click()
    await page.getByRole("option", { name: "22ct" }).click()
}

for (const [cards, width] of [["", 1440], ["v11", 390], ["v09,v10", 1440], ["v09,v10,v11", 390]] as const) {
    test(`scrap line with "${cards}" at ${width}px: unchanged without it, one total with it`, async ({ browser }) => {
        const off = await open(browser, cards, width)
        await expect(off.page.getByRole("button", { name: "Add scrap or melt" })).toHaveCount(0)
        const before = await copies(off.page, cards)
        await off.context.close()

        const on = `v05,${cards}`
        const { context, page } = await open(browser, on, width)
        expect(await copies(page, on)).toEqual(before)

        await addScrap(page)
        // 2 x 1,960.00 + 460.55 = 4,380.55
        await expect(total(page)).toHaveText("€4,381")
        const after = await copies(page, on)
        expect(after.message).toContain("* Scrap 22ct 10g: *€461*")
        expect(after.message).toContain("Total buyback: *€4,381*")
        const rows = after.rows.split("\n")
        expect(rows[0]).toBe(before.rows)
        const cells = rows[1]!.split("\t")
        expect([cells[3], cells[4], cells[5], cells[8]]).toEqual(["1", "Scrap 22ct 10g", "2000", "460.55"])
        expect(rows.reduce((sum, row) => sum + Number(row.split("\t")[3]) * Number(row.split("\t")[8]), 0)).toBeCloseTo(4380.55, 2)

        // Price: the scrap line does not count, and is back with Buyback.
        await page.getByRole("button", { name: "Quoting Buyback - switch to Price" }).click()
        await expect(total(page)).toHaveText("€4,140")
        await page.getByRole("button", { name: "Quoting Price - switch to Buyback" }).click()
        await expect(total(page)).toHaveText("€4,381")
        await page.getByRole("button", { name: "Remove scrap line 1" }).click()
        await expect(total(page)).toHaveText("€3,920")
        await context.close()
    })
}

for (const width of [390, 1440]) {
    for (const theme of ["light", "dark"] as const) {
        test(`scrap line screenshot ${width} ${theme}`, async ({ browser }) => {
            const { context, page } = await open(browser, "v05,v09,v10,v11", width, theme)
            await addScrap(page)
            await expect(total(page)).toHaveText("€4,381")
            if (width < 900) {
                for (const name of ["Add scrap or melt", "Remove scrap line 1"]) {
                    expect((await page.getByRole("button", { name }).boundingBox())!.height, name).toBeGreaterThanOrEqual(43.9)
                }
            }
            await page.screenshot({ path: test.info().outputPath("scrap.png") })
            await context.close()
        })
    }
}

test("scrap goes to the Notebook and comes back over the window bridge", async ({ browser }) => {
    const { context, page } = await open(browser, "v05,v09,v10", 1440)
    await addScrap(page)
    await expect(total(page)).toHaveText("€4,381")
    // Stands in for the Notebook window: takes what is sent, then asks the dashboard to open a list of scrap alone.
    await page.evaluate(() => {
        const channel = new BroadcastChannel("goldilocks-notebook")
        const held = window as unknown as { sent: unknown[]; openScrap: () => void }
        held.sent = []
        channel.onmessage = ({ data }) => {
            if (data.type === "trade-send") {
                held.sent.push(data.list)
                channel.postMessage({ type: "ack", requestId: data.requestId })
            }
            if (data.type === "here") {
                const list = { metal: "GOLD", side: "selling", spot: 2000, liveSpot: true, items: [], scrap: [{ category: "90%", weight: 5 }] }
                channel.postMessage({ type: "open-in-trade", requestId: "b", to: data.dashboardId, list })
            }
        }
        held.openScrap = () => channel.postMessage({ type: "who", requestId: "a" })
    })
    await page.getByRole("button", { name: "Send to notebook" }).click()
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { sent: { scrap?: unknown }[] }).sent.map((l) => l.scrap)))
        .toEqual([[{ category: "22ct", weight: 10 }]])
    // A spot typed in the tool earlier must not price the list that arrives.
    await page.getByRole("button", { name: "Adjust" }).click()
    await page.getByRole("spinbutton", { name: /spot/i }).fill("1500")
    await expect(page.getByText(/Your own spot/)).toBeVisible()
    await page.evaluate(() => (window as unknown as { openScrap: () => void }).openScrap())
    await expect(page.getByText("Scrap 90% 5g")).toBeVisible()
    await expect(page.getByText("Scrap 22ct 10g")).toHaveCount(0)
    // The list is the note's alone: this metal's products go, and the spot follows the card again.
    await expect(total(page)).toHaveText("€461")
    await expect(page.getByText(/Your own spot/)).toHaveCount(0)
    await context.close()
})

test("two identical scrap lines are both counted, on screen, in the rows and with both prices", async ({ browser }) => {
    const { context, page } = await open(browser, "v05,v09,v10,v11", 1440)
    await addScrap(page)
    await page.getByRole("button", { name: "Add scrap or melt" }).click()
    await page.getByLabel("Weight in grams of scrap line 2").fill("10")
    await page.getByRole("combobox", { name: "Category of scrap line 2" }).click()
    await page.getByRole("option", { name: "22ct" }).click()
    // 3,920.00 + 2 x 460.55 = 4,841.10
    await expect(total(page)).toHaveText("€4,841")
    const { message, rows } = await copies(page, "v11")
    expect(message.match(/\* Scrap 22ct 10g/g)).toHaveLength(2)
    expect(rows.split("\n").filter((row) => row.includes("Scrap 22ct 10g"))).toHaveLength(2)

    await page.getByRole("button", { name: "Send to customer" }).click()
    const window = page.getByRole("dialog", { name: "Send to customer" })
    await window.getByRole("button", { name: "Buyback and Price" }).click()
    await expect(window.getByRole("region", { name: "Message preview" })).toContainText("Total buyback: *€4,841*")
    await context.close()
})
