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
const show = ({ orders = rows, failed = false, client = new QueryClient({ defaultOptions: { queries: { retry: false } } }) } = {}) =>
    render(<QueryClientProvider client={client}><CollectionsBoard rows={orders} loading={false} failed={failed} onOpen={() => {}} /></QueryClientProvider>)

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

    it("does not call a failed load an empty list", () => {
        api.collectionChecks.mockResolvedValue([])
        show({ orders: [], failed: true })
        expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded")
        expect(screen.queryByText("Nothing is waiting to be collected.")).not.toBeInTheDocument()
    })

    it("warns that older rows may be stale, and states how far back it looks", () => {
        api.collectionChecks.mockResolvedValue([])
        show({ failed: true })
        expect(screen.getByRole("alert")).toHaveTextContent("may be out of date")
        expect(screen.getByText(/last 120 days/)).toBeInTheDocument()
    })

    it("stops ticking when the checklist fails to refresh", async () => {
        api.collectionChecks.mockResolvedValueOnce([tick("BAGGED")]).mockRejectedValue(new Error("down"))
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        show({ client })
        await vi.waitFor(() => expect(screen.getByRole("checkbox", { name: "Bag is in the customer safe" })).toBeEnabled())
        await client.refetchQueries()
        expect(await screen.findByRole("alert")).toHaveTextContent("could not be refreshed")
        for (const box of screen.getAllByRole("checkbox")) expect(box).toBeDisabled()
    })
})
