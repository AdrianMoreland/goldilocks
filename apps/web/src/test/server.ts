import { setupServer } from "msw/node"

/** The mocked API of the web tests. A test adds its own handlers with `server.use(...)`. */
export const server = setupServer()
