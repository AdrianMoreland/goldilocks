// Addresses of the old website, sent to the matching page of this one. Only addresses whose target exists are listed.
// The login gate wraps these (worker/index.ts), so an anonymous visitor is asked to sign in before any redirect.

interface Assets {
  fetch(request: Request): Promise<Response>;
}

export const OLD_ADDRESSES: ReadonlyMap<string, string> = new Map([
  ["/shop", "/buy"],
  ["/stock", "/buy"],
  ["/gold", "/buy?metal=gold"],
  ["/products-categories/gold", "/buy?metal=gold"],
  ["/products-categories/gold-bars", "/buy?metal=gold&type=bar"],
  ["/products-categories/gold-coins", "/buy?metal=gold&type=coin"],
  ["/products-categories/silver", "/buy?metal=silver"],
  ["/products-categories/silver-bars", "/buy?metal=silver&type=bar"],
  ["/products-categories/silver-coins", "/buy?metal=silver&type=coin"],
  ["/products-categories/platinum-palladium", "/buy?metal=platinum,palladium"],
  ["/products-categories/bars-platinum-palladium", "/buy?metal=platinum,palladium&type=bar"],
  ["/products-categories/coins-platinum-palladium", "/buy?metal=platinum,palladium&type=coin"],
]);

/** The new address for an old one, with or without its trailing slash. Other query values are kept. */
export function redirectTarget(url: URL): string | null {
  const target = OLD_ADDRESSES.get(url.pathname.replace(/\/$/, ""));
  if (!target) return null;
  const next = new URL(target, url);
  for (const [key, value] of url.searchParams) {
    if (!next.searchParams.has(key)) next.searchParams.append(key, value);
  }
  return next.pathname + next.search;
}

export function withOldAddressRedirects(assets: Assets): Assets {
  return {
    async fetch(request) {
      const location = redirectTarget(new URL(request.url));
      // Temporary (302) while the site is unreleased, so browsers do not remember a mapping that may still change.
      return location ? new Response(null, { status: 302, headers: { Location: location } }) : assets.fetch(request);
    },
  };
}
