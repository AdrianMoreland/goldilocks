import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { OrderDetail } from "@goldilocks/shared-types"
import { queryKeys } from "@/lib/query-keys"
import { OrderPanel } from "./order-panel"

vi.mock("@/api/orders.api", () => ({ useOrdersApi: () => ({}) }))
vi.mock("./orders-ui", () => ({ LifecycleChips: () => null, TaskRow: () => null, STEP_LABELS: {} }))

const order: OrderDetail = {
    id: 1,
    reference: "DU-G2026461",
    client: "Test Client",
    branchCode: "DU",
    metal: "GOLD",
    qty: 4,
    product: "1oz Krugerrand",
    date: "2026-11-02",
    amount: 16890,
    cpty: null,
    supplierInvoice: null,
    lifecycle: "PAID",
    source: "UNDECIDED",
    queues: [],
    nextAction: { code: "NONE", label: "Nothing", who: null, step: null },
    openTasks: 0,
    events: [],
    tasks: [],
    allowedSteps: [],
    notes: null,
    largeCash: true,
}

const html = (largeCash: boolean) => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.orders.detail(1), { ...order, largeCash })
    return renderToString(
        <QueryClientProvider client={client}>
            <OrderPanel id={1} onStep={() => {}} onTaskDone={() => {}} busy={false} />
        </QueryClientProvider>,
    )
}

describe("OrderPanel large cash note", () => {
    it("shows only on an order flagged as large cash", () => {
        expect(html(true)).toContain("Cash of EUR 10,000 or more")
        expect(html(false)).not.toContain("Cash of EUR 10,000 or more")
    })
})
