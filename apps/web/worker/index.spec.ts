import { describe, expect, it } from "vitest"
import worker, { redirectTarget } from "./index"

describe("staff link redirect", () => {
    it("redirects workers.dev hosts to the staff app, keeping path and query", () => {
        expect(redirectTarget(new URL("https://goldilocks.merriongold.workers.dev/dashboard?x=1"))).toBe(
            "https://app.merrion.gold/dashboard?x=1",
        )
        expect(redirectTarget(new URL("https://goldilocks-web.merriongold.workers.dev/"))).toBe("https://app.merrion.gold/")
    })

    it("leaves the custom domain alone", () => {
        expect(redirectTarget(new URL("https://app.merrion.gold/admin"))).toBeNull()
    })

    it("answers a workers.dev request with a 302 and serves others from assets", async () => {
        const assets = { fetch: async () => new Response("asset") }
        const moved = await worker.fetch(new Request("https://goldilocks.merriongold.workers.dev/a?b=2"), { ASSETS: assets })
        expect(moved.status).toBe(302)
        expect(moved.headers.get("location")).toBe("https://app.merrion.gold/a?b=2")
        const served = await worker.fetch(new Request("https://app.merrion.gold/a"), { ASSETS: assets })
        expect(await served.text()).toBe("asset")
    })

    it("asks search engines not to list the test site, and leaves the staff app's answers as they are", async () => {
        const assets = { fetch: async () => new Response("asset", { headers: { etag: "abc" } }) }
        const test = await worker.fetch(new Request("https://next.merrion.gold/dashboard"), { ASSETS: assets })
        expect(await test.text()).toBe("asset")
        expect(test.headers.get("etag")).toBe("abc")
        expect(test.headers.get("x-robots-tag")).toBe("noindex, nofollow")
        const staff = await worker.fetch(new Request("https://app.merrion.gold/dashboard"), { ASSETS: assets })
        expect(staff.headers.get("x-robots-tag")).toBeNull()
    })
})
