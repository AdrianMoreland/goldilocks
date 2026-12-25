import { expect, test } from "@playwright/test"
import { mockApi } from "./mock-api"

test("smoke: the dashboard loads, a ticked product is copied", async ({ context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context)

    const page = await context.newPage()
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/dashboard")

    const row = page.getByRole("row", { name: /1oz Krugerrand/ })
    await row.getByRole("checkbox", { name: "Select row" }).click()
    await expect(row.getByRole("checkbox", { name: "Select row" })).toBeChecked()

    await page.getByRole("tab", { name: "Trade" }).click()
    await page.getByRole("button", { name: "Easy Copy" }).click()
    await page.getByRole("button", { name: /^Price only/ }).click()

    await expect(page.getByText("Copied 1 row to clipboard")).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain("1oz Krugerrand")
    expect(copied).toContain("€2,070")
    expect(copied).not.toContain("1oz Gold Bar")
    expect(errors).toEqual([])
})
