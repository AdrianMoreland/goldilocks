import { expect, test, type Browser, type BrowserContext } from "@playwright/test"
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

/** Every figure of the Builder, Profit and loss and Scenario, from the Portfolio tab or the window. */
async function figures(browser: Browser, cards: string) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 844 }, locale: "en-IE", timezoneId: "Europe/Dublin" })
    await mockApi(context)
    const checkSwitched = await switchOn(context, cards)
    const page = await context.newPage()
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
    checkSwitched()

    const on = cards.includes("v10")
    if (on) await page.getByRole("button", { name: "Plan a budget" }).click()
    else await page.getByRole("tab", { name: "Portfolio" }).click()
    const scope = on ? page.getByRole("dialog", { name: "Plan a budget" }) : page.getByRole("tabpanel", { name: "Portfolio" })
    const part = async (tab: string, option: string) => {
        if (on) return scope.getByRole("tab", { name: tab }).click()
        await scope.getByRole("combobox", { name: "Choose a tool" }).click()
        await page.getByRole("option", { name: option }).click()
    }
    const read: string[] = []
    const money = async () => ((await scope.innerText()).match(/[+-]?€[\d.,]+|[+-]?[\d.]+%|[\d.]+g\b/g) ?? []).join(" ")

    await part("Builder", "Builder")
    await scope.getByRole("button", { name: "Build portfolio options" }).click()
    await expect(scope.getByText("Flexible", { exact: true })).toBeVisible()
    read.push(await money())
    await part("Profit and loss", "P/L")
    await expect(scope.getByText("-€110", { exact: false })).toBeVisible()
    read.push(await money())
    await part("Scenario", "Scenario")
    await expect(scope.getByText("Change in value")).toBeVisible()
    read.push(await money())
    await context.close()
    return read
}

test("Plan a budget shows the same figures as the Portfolio tab", async ({ browser }) => {
    const before = await figures(browser, "v11")
    expect(before.join(" ")).toContain("€6,210")
    expect(await figures(browser, "v10,v11")).toEqual(before)
})

for (const width of [1440, 390]) {
    for (const theme of ["light", "dark"] as const) {
        test(`Plan a budget at ${width}px, ${theme}: build, and add an option to the quote`, async ({ context }, info) => {
            await mockApi(context, { notes: [], theme })
            const checkSwitched = await switchOn(context, "v10")
            const page = await context.newPage()
            await page.setViewportSize({ width, height: 844 })
            await page.goto("/dashboard")
            await expect(page.getByRole("heading", { name: "Pricing Workbook" })).toBeVisible({ timeout: 20_000 })
            checkSwitched()
            if (width < 900) await page.getByRole("button", { name: "Toggle pricing tools panel" }).click()
            await expect(page.getByRole("tab", { name: "Portfolio" })).toHaveCount(0)
            await page.getByRole("button", { name: "Plan a budget" }).click()

            const window = page.getByRole("dialog", { name: "Plan a budget" })
            const shot = async (name: string) => {
                await page.waitForTimeout(300)
                await info.attach(name, { body: await page.screenshot(), contentType: "image/png" })
                await page.screenshot({ path: info.outputPath(`${name}-${width}-${theme}.png`) })
                // Nothing to scroll sideways.
                expect(await window.evaluate((el) => [...el.querySelectorAll("div")].every((d) => d.scrollWidth <= d.clientWidth + 1 || getComputedStyle(d).overflowX === "hidden"))).toBe(true)
            }
            await window.getByRole("button", { name: "Build portfolio options" }).click()
            const add = window.getByRole("button", { name: "Add to quote: Balanced" })
            await expect(add).toBeVisible()
            await shot("builder")
            if (width < 900) {
                const small = await window.locator("button:visible, input:visible").evaluateAll((els) =>
                    els.filter((el) => el.getBoundingClientRect().height < 43.9).map((el) => el.outerHTML.slice(0, 120)),
                )
                expect(small).toEqual([])
            }
            await window.getByRole("tab", { name: "Profit and loss" }).click()
            await expect(window.getByText("Profit if sold back today")).toBeVisible()
            await shot("pl")
            await window.getByRole("tab", { name: "Scenario" }).click()
            await expect(window.getByText("Portfolio value")).toBeVisible()
            await shot("scenario")

            await window.getByRole("tab", { name: "Builder" }).click()
            await add.click()
            await expect(window).toHaveCount(0)
            // The list started with one bar; the option adds two bars and one coin.
            await expect(page.getByLabel(/^Quantity of 1oz Gold Bar/)).toHaveValue("3")
            await expect(page.getByLabel(/^Quantity of 1oz (Gold )?Krugerrand/)).toHaveValue("1")
            // Four units at the mock's 2,070 each.
            await expect(page.getByText(/^Total price to customer/).locator("..").locator("span").last()).toHaveText("€8,280")
        })
    }
}
