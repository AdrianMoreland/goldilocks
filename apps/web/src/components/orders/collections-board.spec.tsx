// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { CollectionCheck, OrderRow } from "@goldilocks/shared-types"
import { CollectionsBoard } from "./collections-board"

const api = vi.hoisted(() => ({ collectionChecks: vi.fn(), setCollectionCheck: vi.fn() }))
vi.mock("@/api/orders.api", () => ({ useOrdersApi: () => api }))

const row = (over: Partial<OrderRow>): OrderRow => ({
    id: 1, reference: "DU-G1", client: "Ready Customer", branchCode: "DU", metal: "GOLD", qty: 2, product: "1oz Krugerrand", date: "2026-12-01", amount: null,
    cpty: null, supplierInvoice: null, lifecycle: "MATCHED", source: "STOCK", queues: [], nextAction: { code: "COLLECT", label: "", who: null, step: null }, openTasks: 0, ...over,
})
const rows = [row({}), row({ id: 2, client: "Waiting Customer", lifecycle: "ORDERED" }), row({ id: 3, client: "Gone Customer", lifecycle: "COLLECTED" })]
const tick = (item: CollectionCheck["item"]): CollectionCheck => ({ tradeId: 1, item, by: "a@b.ie", at: "2026-12-24T09:00:00.000Z" })
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CollectionsBoard rows={rows} loading={false} onOpen={() => {}} /></QueryClientProvider>)

describe("CollectionsBoard", () => {
    it("separates what is ready from what is coming and leaves collected orders out", async () => {
        api.collectionChecks.mockResolvedValue([])
        show()
        const ready = screen.getByRole("region", { name: "Ready to collect" })
        expect(within(ready).getByText("Ready Customer")).toBeInTheDocument()
        expect(within(screen.getByRole("region", { name: "Coming up" })).getByText("With the supplier")).toBeInTheDocument()
        expect(screen.queryByText("Gone Customer")).not.toBeInTheDocument()
    })

    it("shows bag ready once the last check is ticked", async () => {
        api.collectionChecks.mockResolvedValue([tick("CONTENTS"), tick("BAGGED")])
        api.setCollectionCheck.mockResolvedValue([tick("CONTENTS"), tick("BAGGED"), tick("INVOICE")])
        show()
        const box = await screen.findByRole("checkbox", { name: "Paid and invoiced in BC" })
        await vi.waitFor(() => expect(box).toBeEnabled())
        expect(screen.queryByText("Bag ready")).not.toBeInTheDocument()
        await userEvent.click(box)
        expect(api.setCollectionCheck).toHaveBeenCalledWith(1, { item: "INVOICE", done: true })
        expect(await screen.findByText("Bag ready")).toBeInTheDocument()
    })

    it("cannot be ticked when the checklist did not load", async () => {
        api.collectionChecks.mockRejectedValue(new Error("down"))
        show()
        expect(await screen.findByRole("alert")).toBeInTheDocument()
        for (const box of screen.getAllByRole("checkbox")) expect(box).toBeDisabled()
    })
})
