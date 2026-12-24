import { describe, expect, it, vi } from "vitest";

import { withProductFallback } from "./pages";

const assets = () => ({
  fetch: vi.fn(async (request: Request) => {
    const { pathname } = new URL(request.url);
    return pathname === "/__spa-fallback" ? new Response("app") : new Response("missing", { status: 404 });
  }),
});

const get = (path: string) => new Request(`https://shop.example${path}`);

describe("withProductFallback", () => {
  it("serves the app for a product page that was not prerendered", async () => {
    const response = await withProductFallback(assets()).fetch(get("/product/new-bar"));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("app");
  });

  it("leaves other missing files as they are", async () => {
    for (const path of ["/nothing", "/product/a/b", "/product/x.webp"]) {
      expect((await withProductFallback(assets()).fetch(get(path))).status).toBe(404);
    }
  });
});
