// Login gate for the unreleased site. Runs in the Worker in front of the static build (worker/index.ts), so every
// request is checked on the server before any page is served. Accounts are Goldilocks accounts: the Worker calls
// the API's own /auth endpoints (server to server, so no CORS) and never talks to the identity provider itself.

export interface GateEnv {
  /** Origin of the Goldilocks API, e.g. https://api.example.com. */
  API_URL?: string;
  /** "off" disables the gate. Anything else (including unset) keeps it on, so a missing variable fails closed. */
  SITE_AUTH_GATE?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export const ACCESS_COOKIE = "gl_site_at";
export const REFRESH_COOKIE = "gl_site_rt";
export const LOGIN_PATH = "/__login";
export const LOGOUT_PATH = "/__logout";
const GENERIC_ERROR = "Those details did not work. Please try again.";
const CACHE_MS = 30_000;

// Hashed build output and icons only. Everything else, pages and product images included, needs a session.
const PUBLIC_PREFIXES = ["/assets/"];
const PUBLIC_FILES = new Set(["/favicon.ico", "/favicon.svg", "/robots.txt"]);

export function isGateOn(env: GateEnv): boolean {
  return (env.SITE_AUTH_GATE ?? "on").trim().toLowerCase() !== "off";
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_FILES.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/** Only same-site relative paths are allowed as a redirect target (no open redirect). */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  if (value.startsWith(LOGIN_PATH) || value.startsWith(LOGOUT_PATH)) return "/";
  return value;
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function sessionCookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function sessionCookies(accessToken: string, refreshToken: string | null): string[] {
  const out = [sessionCookie(ACCESS_COOKIE, accessToken, 60 * 60 * 24 * 7)];
  if (refreshToken) out.push(sessionCookie(REFRESH_COOKIE, refreshToken, 60 * 60 * 24 * 30));
  return out;
}

export function clearedCookies(): string[] {
  return [sessionCookie(ACCESS_COOKIE, "", 0), sessionCookie(REFRESH_COOKIE, "", 0)];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function loginPage(next: string, error: boolean): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Sign in | Merrion Gold</title>
<style>
:root{color-scheme:light dark;--bg:#faf7f2;--fg:#141210;--card:#fff;--muted:#6b6358;--border:#e4dccd;--gold:#b8893f;--gold-text:#8f6a2e;--err:#a63d2f}
@media (prefers-color-scheme:dark){:root{--bg:#141210;--fg:#faf7f2;--card:#1d1a17;--muted:#c9c0b0;--border:#3a342d;--gold-text:#d4a95a;--err:#e8806f}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 Inter,system-ui,sans-serif;padding:16px}
main{width:100%;max-width:380px;background:var(--card);border:1px solid var(--border);border-radius:8px;padding:32px 24px}
h1{font:600 28px Georgia,"Playfair Display",serif;margin:0 0 4px}p{color:var(--muted);margin:0 0 24px}
label{display:block;font-size:14px;margin:16px 0 4px}input{width:100%;padding:10px 12px;font:inherit;color:inherit;background:transparent;border:1px solid var(--border);border-radius:6px}
input:focus-visible,button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
button{margin-top:24px;width:100%;padding:11px;font:600 16px inherit;background:var(--gold);color:#141210;border:0;border-radius:6px;cursor:pointer}
.err{color:var(--err);font-size:14px;margin:16px 0 0}
</style></head><body><main>
<h1>Merrion Gold</h1><p>This site is not public yet. Sign in with your Goldilocks account.</p>
<form method="post" action="${LOGIN_PATH}">
<input type="hidden" name="next" value="${esc(next)}">
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required autofocus>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
${error ? `<p class="err" role="alert">${GENERIC_ERROR}</p>` : ""}
<button type="submit">Sign in</button></form></main></body></html>`;
}

type Session = { accessToken: string; refreshToken: string | null };
const validCache = new Map<string, number>();

async function apiOk(env: GateEnv, token: string): Promise<boolean> {
  const hit = validCache.get(token);
  if (hit && hit > Date.now()) return true;
  try {
    const res = await fetch(`${env.API_URL}/auth/me`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return false;
    if (validCache.size > 500) validCache.clear();
    validCache.set(token, Date.now() + CACHE_MS);
    return true;
  } catch {
    return false; // API unreachable: fail closed
  }
}

async function apiRefresh(env: GateEnv, refreshToken: string): Promise<Session | null> {
  try {
    const res = await fetch(`${env.API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<Session>;
    return body.accessToken ? { accessToken: body.accessToken, refreshToken: body.refreshToken ?? refreshToken } : null;
  } catch {
    return null;
  }
}

async function apiLogin(env: GateEnv, email: string, password: string): Promise<Session | null> {
  try {
    const res = await fetch(`${env.API_URL}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<Session>;
    return body.accessToken ? { accessToken: body.accessToken, refreshToken: body.refreshToken ?? null } : null;
  } catch {
    return null;
  }
}

function withHeaders(res: Response, cookies: string[] = [], html = false): Response {
  const out = new Response(res.body, res);
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (html || (out.headers.get("content-type") ?? "").includes("text/html")) {
    out.headers.set("Cache-Control", "private, no-store");
  }
  for (const c of cookies) out.headers.append("Set-Cookie", c);
  return out;
}

function redirect(location: string, cookies: string[] = []): Response {
  return withHeaders(new Response(null, { status: 303, headers: { Location: location } }), cookies, true);
}

function page(next: string, error: boolean, status: number): Response {
  return withHeaders(
    new Response(loginPage(next, error), { status, headers: { "content-type": "text/html; charset=utf-8" } }),
    [],
    true,
  );
}

export async function handleRequest(request: Request, env: GateEnv): Promise<Response> {
  if (!isGateOn(env)) return env.ASSETS.fetch(request);
  if (!env.API_URL) return withHeaders(new Response("Site unavailable", { status: 503 }), [], true); // fail closed

  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === LOGOUT_PATH) return redirect(LOGIN_PATH, clearedCookies());

  if (pathname === LOGIN_PATH) {
    if (request.method === "POST") {
      const form = await request.formData().catch(() => null);
      const next = safeNext(String(form?.get("next") ?? ""));
      const email = String(form?.get("email") ?? "").trim();
      const password = String(form?.get("password") ?? "");
      const session = email && password ? await apiLogin(env, email, password) : null;
      if (!session) return page(next, true, 401);
      return redirect(next, sessionCookies(session.accessToken, session.refreshToken));
    }
    return page(safeNext(url.searchParams.get("next")), false, 200);
  }

  if (isPublicPath(pathname)) return withHeaders(await env.ASSETS.fetch(request));

  const cookies = parseCookies(request.headers.get("cookie"));
  const access = cookies[ACCESS_COOKIE];
  if (access && (await apiOk(env, access))) return withHeaders(await env.ASSETS.fetch(request));

  const refresh = cookies[REFRESH_COOKIE];
  if (refresh) {
    const next = await apiRefresh(env, refresh);
    if (next) {
      validCache.set(next.accessToken, Date.now() + CACHE_MS);
      return withHeaders(await env.ASSETS.fetch(request), sessionCookies(next.accessToken, next.refreshToken));
    }
  }

  // Not signed in. Send a browser to the login page; anything else gets a plain 401.
  const wantsPage = request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");
  const clear = access || refresh ? clearedCookies() : [];
  if (!wantsPage) return withHeaders(new Response("Unauthorized", { status: 401 }), clear, true);
  return redirect(`${LOGIN_PATH}?next=${encodeURIComponent(pathname + url.search)}`, clear);
}
