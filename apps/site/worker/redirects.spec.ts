import { afterEach, describe, expect, it, vi } from "vitest";

import { handleRequest } from "./gate";
import { OLD_ADDRESSES, redirectTarget, withOldAddressRedirects } from "./redirects";

const assets = () => ({ fetch: vi.fn(async () => new Response("page")) });
const get = (path: string) => new Request(`https://shop.example${path}`, { headers: { accept: "text/html" } });
const target = (path: string) => redirectTarget(new URL(get(path).url));

afterEach(() => vi.unstubAllGlobals());

describe("old address redirects", () => {
  it("sends each old address to its new page, with or without the trailing slash", () => {
    for (const [from, to] of OLD_ADDRESSES) {
      for (const path of [from, `${from}/`]) {
        const location = new URL(target(path) ?? "", "https://shop.example");
        const expected = new URL(to, "https://shop.example");
        expect(location.pathname).toBe(expected.pathname);
        expect([...location.searchParams]).toEqual([...expected.searchParams]);
      }
    }
  });

  it("points only at the store page", () => {
    for (const to of OLD_ADDRESSES.values()) expect(new URL(to, "https://shop.example").pathname).toBe("/buy");
  });

  it("keeps other query values without overriding the mapped filter", () => {
    expect(target("/shop/?utm_source=mail")).toBe("/buy?utm_source=mail");
    expect(target("/gold/?metal=silver&q=bar")).toBe("/buy?metal=gold&q=bar");
  });

  it("answers 302, and passes every other address to the assets", async () => {
    const inner = assets();
    const response = await withOldAddressRedirects(inner).fetch(get("/shop/"));
    expect([response.status, response.headers.get("Location")]).toEqual([302, "/buy"]);
    expect(inner.fetch).not.toHaveBeenCalled();
    for (const path of ["/buy", "/shop/x", "/products/a.webp", "/"]) {
      expect((await withOldAddressRedirects(inner).fetch(get(path))).status).toBe(200);
    }
  });

  it("stays behind the login gate: an anonymous visitor only reaches the sign-in page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    const env = { API_URL: "https://api.test", ASSETS: withOldAddressRedirects(assets()) };
    const response = await handleRequest(get("/gold/"), env);
    expect([response.status, response.headers.get("Location")]).toEqual([303, "/__login?next=%2Fgold%2F"]);
  });
});
