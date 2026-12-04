import { route, type RouteConfig } from "@react-router/dev/routes";

import { NEWS_SUMMARIES } from "../../content/news";

// /news/ and one route per post at its canonical path on merriongold.ie. All are static, so all are prerendered.
export const NEWS_ROUTES = [
  route("news", "routes/news/index.tsx"),
  ...NEWS_SUMMARIES.map((p) => route(p.slug, "routes/news/post.tsx", { id: `news-${p.slug}` })),
] satisfies RouteConfig;

export default NEWS_ROUTES;
