import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { queryKeys } from "./query-keys"
import { endSession, tokenStore } from "./session"

describe("endSession", () => {
    afterEach(() => vi.unstubAllGlobals())

    it("drops every cached query when the session ends", () => {
        const store = new Map<string, string>()
        vi.stubGlobal("localStorage", {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
            removeItem: (k: string) => void store.delete(k),
        })
        const client = new QueryClient()
        client.setQueryData(queryKeys.knowledge.documents, ["sop"])
        tokenStore.set("a", "r")

        endSession(client)

        expect(client.getQueryData(queryKeys.knowledge.documents)).toBeUndefined()
        expect(tokenStore.getAccess()).toBeFalsy()
    })
})
