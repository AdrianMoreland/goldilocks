"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.originList = void 0;
exports.corsDecision = corsDecision;
const originList = (raw) => (raw ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
exports.originList = originList;
function corsDecision(requestOrigin, path, staffOrigins, siteOrigins) {
    if (requestOrigin && staffOrigins.includes(requestOrigin))
        return { origin: true, credentials: true };
    if (requestOrigin &&
        siteOrigins.includes(requestOrigin) &&
        /^\/public(\/|$)/.test(path))
        return {
            origin: true,
            credentials: false,
            methods: ['GET', 'HEAD', 'POST'],
        };
    return { origin: false, credentials: false };
}
//# sourceMappingURL=cors.js.map