import { expect, test } from "@playwright/test"
import { mockApi } from "./mock-api"

test("imports from the Trade tool in one window, saves, reopens and copies the trade sheet rows", async ({ context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const state = await mockApi(context)

    const dashboard = await context.newPage()
    await dashboard.setViewportSize({ width: 1440, height: 900 })
    await dashboard.goto("/dashboard")
    await dashboard.getByRole("tab", { name: "Trade" }).click()
    await expect(dashboard.getByRole("button", { name: "Send to notebook" })).toBeEnabled()

    const notebook = await context.newPage()
    await notebook.goto("/notebook")
    await notebook.getByRole("button", { name: "Import from Trade tool" }).click()
    const note = notebook.getByRole("textbox", { name: "Note" })
    await expect(note).toHaveValue(/1x 1oz Gold/)
    await note.fill(`${await note.inputValue()}\nJane Sample`)

    await notebook.getByRole("button", { name: "Price and save quote" }).click()
    await expect(notebook.getByRole("region", { name: "Quote" })).toBeVisible()
    await expect(notebook.getByText("Saved", { exact: true })).toBeVisible()
    expect(state.notes).toHaveLength(1)

    // Closed and opened again: everything comes back from the server.
    await notebook.reload()
    await notebook.getByRole("button", { name: "All notes", exact: true }).click()
    await notebook.getByRole("button", { name: /Jane Sample/ }).first().click()
    await expect(note).toHaveValue(/Jane Sample/)

    await notebook.getByRole("button", { name: "Copy trade sheet rows" }).click()
    await expect(notebook.getByText("Gold rows copied.")).toBeVisible()
    const rows = await notebook.evaluate(() => navigator.clipboard.readText())
    expect(rows).toContain("Jane Sample")
    expect(rows).toContain("1oz bar")
    expect(rows).toContain("\t")
    await expect.poll(() => state.notes[0]!.quotes[0]!.sentAt).not.toBeNull()

    // And the other way: a list sent from the Trade tool lands in the open note.
    await dashboard.getByRole("button", { name: "Send to notebook" }).click()
    await expect(note).toHaveValue(/(1x 1oz Gold[^\n]*[\s\S]*){2}/)
})

test("drops the side warning with its note", async ({ context }) => {
    await mockApi(context)
    const dashboard = await context.newPage()
    await dashboard.setViewportSize({ width: 1440, height: 900 })
    await dashboard.goto("/dashboard")
    await dashboard.getByRole("tab", { name: "Trade" }).click()

    const notebook = await context.newPage()
    await notebook.goto("/notebook")
    await notebook.getByRole("textbox", { name: "Note" }).fill("buyback\nJane Sample")
    await dashboard.getByRole("button", { name: "Send to notebook" }).click()
    await expect(notebook.getByText(/this note is a buyback/)).toBeVisible()

    await notebook.getByRole("button", { name: "New note" }).click()
    await expect(notebook.getByText(/this note is a buyback/)).toBeHidden()
})

test("moves tomorrow to today after midnight in Write", async ({ context }) => {
    const beforeMidnight = "2026-12-22T23:59:00Z"
    await mockApi(context, { notes: [], theme: "light", createdAt: beforeMidnight })
    const notebook = await context.newPage()
    await notebook.clock.install({ time: new Date(beforeMidnight) })
    await notebook.goto("/notebook")
    await notebook.getByRole("textbox", { name: "Note" }).fill("task\nring Jane tomorrow at 10")
    await expect(notebook.getByText("tomorrow 10:00")).toBeVisible()

    await notebook.clock.fastForward("02:00")
    await expect(notebook.getByText("today 10:00")).toBeVisible()
})

test("asks again when the +2% fee changes while a copy is held for an old spot", async ({ context }) => {
    await mockApi(context)
    const notebook = await context.newPage()
    await notebook.clock.install()
    await notebook.goto("/notebook")
    await notebook.getByRole("textbox", { name: "Note" }).fill("1x 1oz gold bar\nJane Sample")
    await notebook.getByRole("button", { name: "Price and save quote" }).click()
    await expect(notebook.getByRole("region", { name: "Quote" })).toBeVisible()

    // Hours later the quote's spot is old, so the copy is held back.
    await notebook.clock.fastForward("06:00:00")
    await notebook.getByRole("button", { name: "Copy trade sheet rows" }).click()
    await expect(notebook.getByRole("button", { name: "Copy anyway" })).toBeVisible()

    await notebook.getByRole("checkbox", { name: /card\/cash fee/ }).check()
    await expect(notebook.getByRole("button", { name: "Copy anyway" })).toHaveCount(0)
})
