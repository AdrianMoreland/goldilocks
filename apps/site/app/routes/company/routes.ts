import { route, type RouteConfig } from "@react-router/dev/routes";

// The company, places and information pages. Each path is prerendered (static output, ADR 0002).
export const COMPANY_ROUTES = [
  route("about", "routes/company/about.tsx"),
  route("about/press", "routes/company/press.tsx"),
  route("locations", "routes/company/locations.tsx"),
  route("locations/dublin-burlington-road", "routes/company/branch-dublin-burlington-road.tsx"),
  route("locations/dublin-blanchardstown", "routes/company/branch-dublin-blanchardstown.tsx"),
  route("locations/cork", "routes/company/branch-cork.tsx"),
  route("safe-deposit-box", "routes/company/storage.tsx"),
  route("contact", "routes/company/contact.tsx"),
  route("faq", "routes/company/faq.tsx"),
  route("terms-and-conditions", "routes/company/terms.tsx"),
  route("privacy-policy", "routes/company/privacy.tsx"),
  route("cookie-policy", "routes/company/cookies.tsx"),
] satisfies RouteConfig;
