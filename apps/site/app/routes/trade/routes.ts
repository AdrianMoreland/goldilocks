import { route, type RouteConfigEntry } from "@react-router/dev/routes";

// Buy, sell and price pages. Paths have no leading or trailing slash here; the site serves them with a trailing slash.
export const TRADE_ROUTES: RouteConfigEntry[] = [
  route("sell-gold", "routes/trade/sell-gold.tsx"),
  route("how-to-buy", "routes/trade/how-to-buy.tsx"),
  route("vat-free-silver", "routes/trade/vat-free-silver.tsx"),
  route("prices", "routes/trade/prices-hub.tsx"),
  route("prices/gold", "routes/trade/price-gold.tsx"),
  route("prices/silver", "routes/trade/price-silver.tsx"),
  route("prices/platinum", "routes/trade/price-platinum.tsx"),
  route("prices/palladium", "routes/trade/price-palladium.tsx"),
];
