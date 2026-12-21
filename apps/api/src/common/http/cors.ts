/** A comma-separated origin list from config, trimmed, without blanks. */
export const originList = (raw: string | undefined): string[] =>
    (raw ?? '')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);

export interface CorsDecision {
    origin: boolean;
    credentials: boolean;
    methods?: string[];
    /** Response headers a page may read. Downloads name their file in Content-Disposition. */
    exposedHeaders?: string[];
}

/**
 * Who may call the API from a browser. The staff app's origins get credentialed access everywhere. The public shop
 * site's origins may only read /public/* and never with credentials, so a page on the shop's origin can never act
 * with a signed-in staff cookie. Everything else is refused.
 */
export function corsDecision(
    requestOrigin: string | undefined,
    path: string,
    staffOrigins: readonly string[],
    siteOrigins: readonly string[],
): CorsDecision {
    if (requestOrigin && staffOrigins.includes(requestOrigin))
        return {
            origin: true,
            credentials: true,
            exposedHeaders: ['Content-Disposition'],
        };
    if (
        requestOrigin &&
        siteOrigins.includes(requestOrigin) &&
        /^\/public(\/|$)/.test(path)
    )
        return {
            origin: true,
            credentials: false,
            methods: ['GET', 'HEAD', 'POST'],
        };
    return { origin: false, credentials: false };
}
