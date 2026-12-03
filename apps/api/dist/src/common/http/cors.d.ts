export declare const originList: (raw: string | undefined) => string[];
export interface CorsDecision {
    origin: boolean;
    credentials: boolean;
    methods?: string[];
}
export declare function corsDecision(requestOrigin: string | undefined, path: string, staffOrigins: readonly string[], siteOrigins: readonly string[]): CorsDecision;
//# sourceMappingURL=cors.d.ts.map