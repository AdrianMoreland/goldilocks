// Staff app Worker. The staff app lives at app.merrion.gold; the old workers.dev links redirect there.
// Every other host (the custom domain) is served straight from the static assets.

export const STAFF_ORIGIN = "https://app.merrion.gold";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export function redirectTarget(url: URL): string | null {
  if (!url.hostname.endsWith(".workers.dev")) return null;
  return STAFF_ORIGIN + url.pathname + url.search;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    const target = redirectTarget(new URL(request.url));
    if (target) return Response.redirect(target, 302);
    return env.ASSETS.fetch(request);
  },
};
