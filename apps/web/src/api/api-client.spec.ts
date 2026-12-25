// @vitest-environment jsdom
import { http, HttpResponse } from "msw"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { VIEW_AS_HEADER } from "@goldilocks/shared-types"
import { server } from "@/test/server"
import { flushClientErrors, recordClientError } from "@/lib/error-log"
import { tokenStore, viewAsStore } from "@/lib/session"
import { ApiError, request } from "@/api/http-client"
import { useApiClient } from "./api-client"
import { API_URL } from "./base"
import { useDocumentsApi } from "./documents.api"

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))
vi.mock("@/lib/error-log", () => ({ recordClientError: vi.fn(() => "E-TEST1"), flushClientErrors: vi.fn() }))

const Item = z.object({ id: z.number() })

/** Answers every request with `reply` and keeps what was sent. */
function capture(reply: () => Response = () => HttpResponse.json({ id: 1 })) {
    const sent: { method: string; url: string; headers: Headers; body: string }[] = []
    server.use(
        http.all("*", async ({ request }) => {
            sent.push({ method: request.method, url: request.url, headers: request.headers, body: await request.text() })
            return reply()
        }),
    )
    return sent
}

const fail = async (promise: Promise<unknown>): Promise<ApiError> => {
    const error = await promise.then(
        () => null,
        (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ApiError)
    return error as ApiError
}

beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.clearAllMocks()
})
afterEach(() => vi.restoreAllMocks())

describe("URLs, methods and headers", () => {
    it("puts a path on the API address and sends the token and the view-as choice", async () => {
        const sent = capture()
        tokenStore.set("access-1", "refresh-1")
        viewAsStore.set("staff")

        await expect(useApiClient().get("/things?q=a%20b", Item)).resolves.toEqual({ id: 1 })

        expect(sent[0].method).toBe("GET")
        expect(sent[0].url).toBe(`${API_URL}/things?q=a%20b`)
        expect(sent[0].headers.get("Authorization")).toBe("Bearer access-1")
        expect(sent[0].headers.get(VIEW_AS_HEADER)).toBe("staff")
        expect(sent[0].headers.get("Content-Type")).toBe("application/json")
    })

    it("sends no Authorization or view-as header when there is neither", async () => {
        const sent = capture()
        await useApiClient().get("/things", Item)
        expect(sent[0].headers.has("Authorization")).toBe(false)
        expect(sent[0].headers.has(VIEW_AS_HEADER)).toBe(false)
    })

    it("leaves a full URL as it is", async () => {
        const sent = capture()
        await useApiClient().get("http://other.test/x", Item)
        expect(sent[0].url).toBe("http://other.test/x")
    })

    it("sends each verb with its JSON body, and none with DELETE or an undefined body", async () => {
        const sent = capture()
        const client = useApiClient()

        await client.post("/things", { a: 1 }, Item)
        await client.put("/things/1", { a: 2 }, Item)
        await client.patch("/things/1", { a: 3 }, Item)
        await client.del("/things/1", Item)
        await client.post("/things/refresh", undefined, Item)

        expect(sent.map((r) => [r.method, r.body])).toEqual([
            ["POST", '{"a":1}'],
            ["PUT", '{"a":2}'],
            ["PATCH", '{"a":3}'],
            ["DELETE", ""],
            ["POST", ""],
        ])
    })

    it("hands back the text of an answer that is not JSON, such as a 204", async () => {
        capture(() => new HttpResponse(null, { status: 204 }))
        await expect(useApiClient().del("/things/1", z.unknown())).resolves.toBe("")
    })

    it("sends waiting error reports once the API answers", async () => {
        capture()
        await useApiClient().get("/things", Item)
        expect(flushClientErrors).toHaveBeenCalledOnce()
    })
})

describe("errors", () => {
    it("toasts and records an answer that does not match its schema", async () => {
        capture(() => HttpResponse.json({ id: "one" }))
        const error = await fail(useApiClient().get("/things", Item))

        expect(error).toMatchObject({ message: "Unexpected response shape", status: null, reference: "E-TEST1" })
        expect(recordClientError).toHaveBeenCalledWith(expect.objectContaining({ kind: "response", method: "GET", path: "/things" }))
        expect(toast.error).toHaveBeenCalledWith("The server sent data the app didn't expect.", expect.anything())
    })

    it("logs an unexpected shape without a toast when the screen asked for no pop-up", async () => {
        capture(() => HttpResponse.json({ id: "one" }))
        const client = useApiClient()

        await fail(client.get("/things", Item, { silentShape: true }))
        expect(toast.error).not.toHaveBeenCalled()
        expect(recordClientError).toHaveBeenCalledOnce()

        await fail(client.get("/things", Item, { quiet: true }))
        expect(toast.error).toHaveBeenCalledOnce()
    })

    it("toasts a refusal with the server's message, joining a list", async () => {
        capture(() => HttpResponse.json({ message: ["a is missing", "b is wrong"] }, { status: 400 }))
        const error = await fail(useApiClient().post("/things", {}, Item))

        expect(error).toMatchObject({ message: "a is missing; b is wrong", status: 400, reference: "E-TEST1" })
        expect(recordClientError).toHaveBeenCalledWith(
            expect.objectContaining({ kind: "http", severity: "warning", statusCode: 400, method: "POST", path: "/things", reportable: false }),
        )
        expect(toast.error).toHaveBeenCalledWith("a is missing; b is wrong")
    })

    it("keeps the server's reference on a server fault and does not report it twice", async () => {
        capture(() => HttpResponse.json({ message: "broke", reference: "E-SERVER" }, { status: 500 }))
        await fail(useApiClient().get("/things", Item))

        expect(recordClientError).toHaveBeenCalledWith(expect.objectContaining({ severity: "error", reference: "E-SERVER", reportable: false }))
        expect(toast.error).toHaveBeenCalledWith("broke", { description: "Ref E-TEST1 - details in Admin panel → Error log." })
    })

    it("says the server cannot be reached when no answer arrives", async () => {
        capture(() => HttpResponse.error())
        const error = await fail(useApiClient().get("/things", Item))

        expect(error).toMatchObject({ message: "Couldn't reach the server", status: null, reference: "E-TEST1" })
        expect(recordClientError).toHaveBeenCalledWith(expect.objectContaining({ kind: "network", path: "/things" }))
        expect(toast.error).toHaveBeenCalledWith("Can't reach the server", expect.anything())
    })

    it.each([
        ["a refusal", () => HttpResponse.json({ message: "no" }, { status: 403 })],
        ["a lost connection", () => HttpResponse.error()],
    ])("stays silent on %s when asked to be quiet", async (_name, reply) => {
        capture(reply)
        const client = useApiClient()
        const quiet = { quiet: true }

        for (const call of [
            () => client.get("/q", Item, quiet),
            () => client.post("/q", {}, Item, quiet),
            () => client.patch("/q", {}, Item, quiet),
            () => client.del("/q", Item, quiet),
        ]) {
            await fail(call())
        }

        expect(toast.error).not.toHaveBeenCalled()
        expect(recordClientError).not.toHaveBeenCalled()
    })
})

describe("cancelling", () => {
    it("forwards the signal to fetch", async () => {
        capture()
        const fetchSpy = vi.spyOn(globalThis, "fetch")
        const { signal } = new AbortController()

        await request("/things", { signal })

        expect(fetchSpy.mock.calls[0][1]?.signal).toBe(signal)
    })

    it("passes an abort through as it is, with no toast and no error-log entry", async () => {
        const aborted = new DOMException("The operation was aborted.", "AbortError")
        vi.spyOn(globalThis, "fetch").mockRejectedValue(aborted)

        await expect(request("/things")).rejects.toBe(aborted)

        expect(toast.error).not.toHaveBeenCalled()
        expect(recordClientError).not.toHaveBeenCalled()
    })
})

describe("session renewal", () => {
    it("renews once after a 401 and repeats the request with the new token", async () => {
        const tokens: (string | null)[] = []
        server.use(
            http.post(`${API_URL}/auth/refresh`, () => HttpResponse.json({ accessToken: "access-2", refreshToken: "refresh-2" })),
            http.get(`${API_URL}/things`, ({ request }) => {
                tokens.push(request.headers.get("Authorization"))
                return tokens.length === 1 ? new HttpResponse(null, { status: 401 }) : HttpResponse.json({ id: 1 })
            }),
        )
        tokenStore.set("access-1", "refresh-1")

        await expect(useApiClient().get("/things", Item)).resolves.toEqual({ id: 1 })
        expect(tokens).toEqual(["Bearer access-1", "Bearer access-2"])
    })

    it("does not renew for a refused sign-in", async () => {
        const sent = capture(() => HttpResponse.json({ message: "Wrong password" }, { status: 401 }))
        tokenStore.set("access-1", "refresh-1")
        await fail(useApiClient().post("/auth/login", {}, Item))
        expect(sent).toHaveLength(1)
    })
})

describe("PDF requests", () => {
    it("takes the file name the server chose and keeps the fallback otherwise", async () => {
        const sent = capture(
            () => new HttpResponse("%PDF", { headers: { "Content-Disposition": 'attachment; filename="chosen.pdf"' } }),
        )
        tokenStore.set("access-1", null)

        await expect(useDocumentsApi().download(3)).resolves.toMatchObject({ filename: "chosen.pdf" })
        capture(() => new HttpResponse("%PDF"))
        await expect(useDocumentsApi().download(3)).resolves.toMatchObject({ filename: "verification-statement.pdf" })

        expect(sent[0]).toMatchObject({ method: "GET", url: `${API_URL}/documents/3/download` })
        expect(sent[0].headers.get("Authorization")).toBe("Bearer access-1")
        expect(sent[0].headers.has("Content-Type")).toBe(false)
    })

    it("uploads the file as a PDF body", async () => {
        const sent = capture(() => HttpResponse.json({ message: "Not a PDF we know" }, { status: 422 }))
        const file = new File(["%PDF"], "x.pdf", { type: "application/pdf" })

        const error = await fail(useDocumentsApi().detect(file))

        expect(error).toMatchObject({ message: "Not a PDF we know", status: 422, reference: "" })
        expect(sent[0]).toMatchObject({ method: "POST", url: `${API_URL}/documents/detect` })
        expect(sent[0].headers.get("Content-Type")).toBe("application/pdf")
        expect(toast.error).not.toHaveBeenCalled()
    })

    it("names the status when a failed download has no message", async () => {
        capture(() => new HttpResponse("nope", { status: 404 }))
        const error = await fail(useDocumentsApi().download(3))
        expect(error.message).toBe("Request failed (404)")
    })
})
