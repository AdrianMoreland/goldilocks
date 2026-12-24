import type { Config } from "@react-router/dev/config";

import sample from "./app/data/catalog.sample.json";

// Static output: every page without URL parameters is rendered to HTML at build time (ADR 0002), plus one page per
// product in the recorded catalogue. A product added later is served the single-page fallback (worker/pages.ts).
// Live prices are fetched in the browser, so no server runs in production.
export default {
  ssr: false,
  prerender: ({ getStaticPaths }) => [...getStaticPaths(), ...sample.products.map((p) => `/product/${p.slug}`)],
} satisfies Config;
