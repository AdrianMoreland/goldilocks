import { index, route, type RouteConfig } from "@react-router/dev/routes";

import { BUY_PRESETS, presetRoutePath } from "./lib/presets";
import { PRODUCT_PAGES, productRoutePath } from "./lib/product-path";
import { TRADE_ROUTES } from "./routes/trade/routes";
import { COMPANY_ROUTES } from "./routes/company/routes";
import { NEWS_ROUTES } from "./routes/news/routes";

export default [
  index("routes/home.tsx"),
  route("buy", "routes/buy.tsx"),
  ...BUY_PRESETS.map((p) => route(presetRoutePath(p), "routes/buy-preset.tsx", { id: p.id })),
  ...PRODUCT_PAGES.map((p) => route(productRoutePath(p), "routes/product.tsx", { id: `product-${p.slug}` })),
  ...TRADE_ROUTES,
  ...COMPANY_ROUTES,
  ...NEWS_ROUTES,
  route("cart", "routes/cart.tsx"),
  route("checkout", "routes/checkout.tsx"),
  route("checkout/confirmation", "routes/checkout-confirmation.tsx"),
  // A living preview of the site components for development; never part of the production build.
  ...(process.env.NODE_ENV === "production" ? [] : [route("components", "routes/components.tsx")]),
] satisfies RouteConfig;
