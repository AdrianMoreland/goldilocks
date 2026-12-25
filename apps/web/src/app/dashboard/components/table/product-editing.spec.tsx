// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Product } from "@goldilocks/shared-types"
import { AddProductDialog } from "./add-product-dialog"
import { DeleteProductDialog } from "./delete-product-dialog"
import { EditProductDialog } from "./edit-product-dialog"

const api = {
    createProduct: vi.fn(async () => ({ id: 2 })),
    updateProduct: vi.fn(async () => ({ id: 1 })),
    deleteProduct: vi.fn(async () => ({ message: "ok" })),
    restoreProduct: vi.fn(async () => ({ id: 1 })),
}
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock("@/api/products.api", () => ({ useProductsApi: () => api }))
vi.mock("sonner", () => ({ toast }))

const product = {
    id: 1,
    sku: "TEST-1OZ",
    name: "Test bar",
    metalType: "GOLD",
    category: "BAR",
    weight: 31.1035,
    spreadSell: 0.035,
    spreadBuy: -0.02,
    vatRate: 0,
    stock: 5,
    description: "",
    updatedAt: "2026-01-01T00:00:00.000Z",
} as Product

const show = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }))

beforeEach(() => vi.clearAllMocks())

describe("inline validation", () => {
    it("shows the message under a field as soon as it is wrong, and nowhere else", () => {
        show(<EditProductDialog product={product} open onOpenChange={vi.fn()} />)
        expect(screen.queryAllByRole("alert")).toHaveLength(0)

        type("Name", "  ")

        expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true")
        expect(screen.getByRole("alert").textContent).toBe("Enter a product name.")
    })

    it("marks every missing field once a save is tried, and saves nothing", () => {
        show(<AddProductDialog open onOpenChange={vi.fn()} />)
        expect(screen.queryAllByRole("alert")).toHaveLength(0)

        press("Add product")

        expect(screen.getAllByRole("alert").map((el) => el.textContent)).toEqual([
            "Enter a product name.",
            "Enter a SKU.",
            "Choose whether this is a bar or a coin.",
            "Weight must be more than 0 g.",
        ])
        expect(screen.getByText("Fix the fields marked above.")).toBeTruthy()
        expect(api.createProduct).not.toHaveBeenCalled()
    })

    it("saves values that were accepted before, unchanged", async () => {
        show(<EditProductDialog product={product} open onOpenChange={vi.fn()} />)
        type("Premium % (Price)", "-1.5")
        type("Stock", "0")

        press("Save changes")

        await waitFor(() => expect(api.updateProduct).toHaveBeenCalled())
        expect(api.updateProduct).toHaveBeenCalledWith(1, expect.objectContaining({ spreadSell: -0.015, stock: 0 }))
    })
})

describe("unsaved changes", () => {
    it("closes straight away when nothing changed", () => {
        const onOpenChange = vi.fn()
        show(<EditProductDialog product={product} open onOpenChange={onOpenChange} />)

        press("Cancel")

        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("asks before Cancel or Escape throw edits away", () => {
        const onOpenChange = vi.fn()
        show(<EditProductDialog product={product} open onOpenChange={onOpenChange} />)
        type("Name", "Renamed bar")

        press("Cancel")
        expect(screen.getByText("Unsaved changes.")).toBeTruthy()
        press("Keep editing")
        expect(screen.queryByText("Unsaved changes.")).toBeNull()

        fireEvent.keyDown(screen.getByLabelText("Name"), { key: "Escape" })
        expect(screen.getByText("Unsaved changes.")).toBeTruthy()
        expect(onOpenChange).not.toHaveBeenCalled()

        press("Discard changes")
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("asks on the Add form too", () => {
        const onOpenChange = vi.fn()
        show(<AddProductDialog open onOpenChange={onOpenChange} />)
        type("SKU", "NEW-1")

        press("Cancel")

        expect(screen.getByText("Unsaved changes.")).toBeTruthy()
        expect(onOpenChange).not.toHaveBeenCalled()
    })

    it("has the browser ask before leaving the page only while there are edits", () => {
        const leaving = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
        show(<EditProductDialog product={product} open onOpenChange={vi.fn()} />)
        expect(leaving()).toBe(false)

        type("Name", "Renamed bar")
        expect(leaving()).toBe(true)

        type("Name", "Test bar")
        expect(leaving()).toBe(false)
    })
})

describe("undo after delete", () => {
    it("offers Undo on the toast, which restores the product", async () => {
        show(<DeleteProductDialog product={product} open onOpenChange={vi.fn()} />)

        press("Delete product")
        await waitFor(() => expect(toast.success).toHaveBeenCalled())
        const [message, options] = toast.success.mock.calls[0]!
        expect(message).toBe("Test bar deleted")
        expect(options.action.label).toBe("Undo")
        expect(api.restoreProduct).not.toHaveBeenCalled()

        options.action.onClick()

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Test bar restored"))
        expect(api.restoreProduct).toHaveBeenCalledWith(1)
    })
})
