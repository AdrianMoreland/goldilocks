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

/** A person's settings that remember what is saved, and every request that would price or keep a quote. */
async function open(context: BrowserContext, cards: string, width: number) {
    await mockApi(context)
    let settings: Record<string, unknown> = {}
    const writes: string[] = []
    await context.route("http://api.invalid/settings/me", async (route) => {
        if (route.request().method() === "PUT") settings = route.request().postDataJSON()
        await route.fulfill({ json: settings, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } })
    })
    context.on("request", (request) => {
        if (/\/notebook\/.*quotes|\/products/.test(request.url()) && request.method() !== "GET") writes.push(request.url())
    })
    const checkSwitched = await switchOn(context, cards)
    const page = await context.newPage()
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    checkSwitched()
    return { page, writes, saved: () => settings }
}

const TITLES = ["Find a product", "The two prices", "Add to a quote", "Total and send", "Tools and Help"]
const offer = (page: Page) => page.getByRole("region", { name: "Show me around" })
const tour = (page: Page) => page.getByRole("dialog").filter({ hasText: /Step \d of 5/ })

/** All five steps by keyboard: each is shown, with an outline inside the window and the words clear of it. */
async function walk(page: Page) {
    for (const [i, title] of TITLES.entries()) {
        const box = tour(page)
        await expect(box.getByRole("heading", { name: title })).toBeVisible()
        await expect(box.getByText(`Step ${i + 1} of 5`)).toBeVisible()
        const outlines = page.locator("[data-tour-outline]")
        await expect(outlines.first()).toBeVisible()
        // The quote is opened for this step, and its total brought into view (below the fold on a phone).
        if (i === 3) await expect(page.locator('[data-tour="total"]')).toBeInViewport({ ratio: 0.9 })
        for (const button of await box.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.9)
        const view = page.viewportSize()!
        const at = (await box.boundingBox())!
        expect(at.x).toBeGreaterThanOrEqual(0)
        expect(at.x + at.width).toBeLessThanOrEqual(view.width)
        expect(at.y).toBeGreaterThanOrEqual(0)
        expect(at.y + at.height).toBeLessThanOrEqual(view.height)
        const next = box.getByRole("button", { name: i === 4 ? "Done" : "Next" })
        await next.focus()
        await page.keyboard.press("Enter")
    }
    await expect(tour(page)).toHaveCount(0)
}

for (const width of [1440, 390]) {
    for (const [name, cards] of [["alone", "v19"], ["with the other cards", "v01,v05,v08,v09,v10,v11,v12,v13,v14,v18,v19"]] as const) {
        test(`Tour at ${width}px, ${name}: five steps, then never offered again`, async ({ context }) => {
            const { page, writes, saved } = await open(context, cards, width)
            await offer(page).getByRole("button", { name: "Show me around" }).click()
            await walk(page)
            expect(saved().tourSeen).toBe(true)
            expect(writes).toEqual([])
            await page.reload()
            await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible()
            await expect(offer(page)).toHaveCount(0)
        })
    }

    test(`Tour at ${width}px: Skip keeps it away, and Help starts it again`, async ({ context }) => {
        await context.route("http://api.invalid/permissions/me", (route) =>
            route.fulfill({ json: ["page.dashboard", "page.knowledge", "page.notebook"], headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } }),
        )
        const { page, saved } = await open(context, "v18,v19", width)
        await offer(page).getByRole("button", { name: "Skip" }).click()
        await expect(offer(page)).toHaveCount(0)
        await expect.poll(() => saved().tourSeen).toBe(true)
        await page.goto("/knowledge")
        await page.getByRole("button", { name: "Show me around" }).click()
        await expect(tour(page)).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(tour(page)).toHaveCount(0)
        await expect(offer(page)).toHaveCount(0)
    })
}

test("Tour switched off: nothing is offered", async ({ context }) => {
    const { page } = await open(context, "v11", 1440)
    await expect(page.getByPlaceholder("Search name or SKU… (/)")).toBeVisible()
    await expect(offer(page)).toHaveCount(0)
})
