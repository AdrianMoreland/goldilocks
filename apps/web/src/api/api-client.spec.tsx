// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { useApiClient } from "./api-client"

const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/lib/error-log", () => ({ recordClientError: () => "E-TEST1" }))
vi.mock("@/hooks/useApi", () => ({ ApiError: class extends Error {}, useApi: () => ({ request: async () => ({}) }) }))

describe("unexpected response shape", () => {
    const schema = z.object({ id: z.number() })

    it("toasts unless the screen asked for no pop-up", async () => {
        const { result } = renderHook(() => useApiClient())
        await expect(result.current.get("/x", schema, { silentShape: true })).rejects.toThrow()
        expect(toast.error).not.toHaveBeenCalled()
        await expect(result.current.get("/x", schema, { quiet: true })).rejects.toThrow()
        expect(toast.error).toHaveBeenCalledTimes(1)
    })
})
