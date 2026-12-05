import {
  isRouteErrorResponse,
  Links,
  useLocation,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import { NotFound } from "./components/not-found";
import { PageFrame } from "./components/page-parts";
import { COMPANY } from "./config/company";
import { THEME_INIT_SCRIPT } from "./lib/theme";
import "./app.css";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Remove once the site is ready to be indexed (launch step in docs/SITE-PLAN.md). */}
        <meta name="robots" content="noindex" />
        {/* Sets the day or night theme before first paint, so the page never flashes the wrong one. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const { pathname } = useLocation();
  if (notFound) {
    return (
      <PageFrame cartBar={false}>
        <NotFound path={pathname} />
      </PageFrame>
    );
  }
  return (
    <main className="mx-auto max-w-2xl px-6 py-24">
      <h1 className="font-heading text-4xl">Something went wrong</h1>
      <p className="mt-4 text-muted-foreground">
        {`Please try again, or call ${COMPANY.phone.display}.`}
      </p>
    </main>
  );
}
