import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("buy", "routes/buy.tsx"),
  route("product/:slug", "routes/product.tsx"),
  route("calculators", "routes/calculators.tsx"),
  route("cart", "routes/cart.tsx"),
  route("checkout", "routes/checkout.tsx"),
  route("checkout/confirmation", "routes/checkout-confirmation.tsx"),
  // A living preview of the site components for development; never part of the production build.
  ...(process.env.NODE_ENV === "production" ? [] : [route("components", "routes/components.tsx")]),
] satisfies RouteConfig;
