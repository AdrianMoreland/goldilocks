// A product added after the last build has no prerendered page. Its address is served the single-page fallback, which
// renders it from the live catalogue. Every other request goes to the static assets unchanged.

interface Assets {
  fetch(request: Request): Promise<Response>;
}

export function withProductFallback(assets: Assets): Assets {
  return {
    async fetch(request) {
      const response = await assets.fetch(request);
      const url = new URL(request.url);
      if (response.status !== 404 || !/^\/product\/[a-z0-9-]+\/?$/.test(url.pathname)) return response;
      return assets.fetch(new Request(new URL("/__spa-fallback", url), request));
    },
  };
}
