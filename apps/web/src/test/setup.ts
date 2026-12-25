import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterAll, afterEach, beforeAll } from "vitest"
import { server } from "./server"

// A request no test has a handler for is refused, so no test reaches a real server.
beforeAll(() => server.listen({ onUnhandledRequest: "error" }))
afterEach(() => {
    cleanup()
    server.resetHandlers()
})
afterAll(() => server.close())
