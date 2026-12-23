import { expect, test } from "@playwright/test"
import { mockApi } from "./mock-api"

test("copies name and product on their own, and links a holdings recap to-do to Documents", async ({ context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await mockApi(context)
    const notebook = await context.newPage()
    await notebook.goto("/notebook")
    const note = notebook.getByRole("textbox", { name: "Note" })
    await note.fill("quote\nJane Sample\n1x 1oz gold")
    const clipboard = () => notebook.evaluate(() => navigator.clipboard.readText())

    await notebook.getByRole("button", { name: "Copy name" }).click()
    await expect.poll(clipboard).toBe("Jane Sample")
    await notebook.getByRole("button", { name: /^Copy 1oz/ }).click()
    await expect.poll(clipboard).toMatch(/1oz/)

    await note.fill("task\nholdings recap Friday")
    await expect(notebook.getByRole("link", { name: "Open Documents" })).toHaveAttribute("href", "/crm/documents")
})
