import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleRequest, isPublicPath, safeNext, type GateEnv } from "./gate";

const assets = { fetch: vi.fn(async () => new Response("<html>page</html>", { headers: { "content-type": "text/html" } })) };
const env = (over: Partial<GateEnv> = {}): GateEnv => ({ API_URL: "https://api.test", ASSETS: assets, ...over });
const req = (path: string, init: RequestInit = {}) =>
  new Request(`https://site.test${path}`, { headers: { accept: "text/html" }, ...init });

let api: ReturnType<typeof vi.fn>;
beforeEach(() => {
  assets.fetch.mockClear();
  api = vi.fn(async () => new Response("{}", { status: 401 }));
  vi.stubGlobal("fetch", api);
});
afterEach(() => vi.unstubAllGlobals());

describe("safeNext", () => {
  it("allows only same-site paths", () => {
    expect(safeNext("/buy?x=1")).toBe("/buy?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil", "", null, "/__login"]) expect(safeNext(bad)).toBe("/");
  });
});

describe("isPublicPath", () => {
  it("exposes only build assets and icons", () => {
    expect(isPublicPath("/assets/app-abc.js")).toBe(true);
    expect(isPublicPath("/buy")).toBe(false);
    expect(isPublicPath("/products/a.jpg")).toBe(false);
  });
});

describe("gate", () => {
  it("redirects unauthenticated page requests to login with next", async () => {
    const res = await handleRequest(req("/buy?x=1"), env());
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/__login?next=%2Fbuy%3Fx%3D1");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("returns 401 to non-page requests and never serves them", async () => {
    const res = await handleRequest(req("/data.json", { headers: { accept: "application/json" } }), env());
    expect(res.status).toBe(401);
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("serves with a valid session, checking the API", async () => {
    api.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const res = await handleRequest(req("/", { headers: { accept: "text/html", cookie: "gl_site_at=tok1" } }), env());
    expect(res.status).toBe(200);
    expect(api.mock.calls[0]![0]).toBe("https://api.test/auth/me");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("rejects a forged cookie", async () => {
    const res = await handleRequest(req("/", { headers: { accept: "text/html", cookie: "gl_site_at=forged" } }), env());
    expect(res.status).toBe(303);
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("fails closed when the API is unreachable or not configured", async () => {
    api.mockRejectedValueOnce(new Error("down"));
    const down = await handleRequest(req("/", { headers: { accept: "text/html", cookie: "gl_site_at=t" } }), env());
    expect(down.status).toBe(303);
    expect((await handleRequest(req("/"), env({ API_URL: "" }))).status).toBe(503);
  });

  it("refreshes an expired access token and rotates cookies", async () => {
    api
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(Response.json({ accessToken: "new", refreshToken: "newr" }));
    const res = await handleRequest(
      req("/", { headers: { accept: "text/html", cookie: "gl_site_at=old; gl_site_rt=r" } }),
      env(),
    );
    expect(res.status).toBe(200);
    const set = res.headers.getSetCookie().join("\n");
    expect(set).toContain("gl_site_at=new");
    expect(set).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });

  it("logs in through the API, sets cookies, redirects back", async () => {
    api.mockResolvedValueOnce(Response.json({ accessToken: "a", refreshToken: "r", user: {} }));
    const body = new URLSearchParams({ email: "a@b.ie", password: "pw", next: "/cart" });
    const res = await handleRequest(req("/__login", { method: "POST", body }), env());
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/cart");
    expect(res.headers.getSetCookie().join("\n")).toMatch(/gl_site_at=a; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    expect(JSON.parse((api.mock.calls[0]![1] as RequestInit).body as string)).toEqual({ email: "a@b.ie", password: "pw" });
  });

  it("shows one generic error for any failed login and ignores a hostile next", async () => {
    const body = new URLSearchParams({ email: "a@b.ie", password: "bad", next: "//evil.com" });
    const res = await handleRequest(req("/__login", { method: "POST", body }), env());
    const html = await res.text();
    expect(res.status).toBe(401);
    expect(html).toContain("Those details did not work");
    expect(html).not.toContain("evil.com");
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("logout clears cookies", async () => {
    const res = await handleRequest(req("/__logout"), env());
    expect(res.headers.getSetCookie().join("\n")).toMatch(/gl_site_at=; .*Max-Age=0/);
  });

  it("is a pass-through when switched off", async () => {
    const res = await handleRequest(req("/buy"), env({ SITE_AUTH_GATE: "off" }));
    expect(res.status).toBe(200);
    expect(api).not.toHaveBeenCalled();
  });

  it("keeps hashed assets public", async () => {
    const res = await handleRequest(req("/assets/x.js"), env());
    expect(res.status).toBe(200);
  });
});
