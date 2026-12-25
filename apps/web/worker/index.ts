// Staff app Worker. The staff app lives at app.merrion.gold; the old workers.dev links redirect there.
// Every other host (the custom domain) is served straight from the static assets.

export const STAFF_ORIGIN = "https://app.merrion.gold";
/** Shows changes before staff get them, with the same real data. Search engines are asked not to list it. */
export const TEST_SITE_HOST = "next.merrion.gold";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export function redirectTarget(url: URL): string | null {
  if (!url.hostname.endsWith(".workers.dev")) return null;
  return STAFF_ORIGIN + url.pathname + url.search;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const target = redirectTarget(url);
    if (target) return Response.redirect(target, 302);
    const asset = await env.ASSETS.fetch(request);
    if (url.hostname !== TEST_SITE_HOST) return asset;
    const unlisted = new Response(asset.body, asset);
    unlisted.headers.set("X-Robots-Tag", "noindex, nofollow");
    return unlisted;
  },
};
